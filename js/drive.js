(() => {
  "use strict";

  const DRIVE_API = "https://www.googleapis.com/drive/v3";
  const DRIVE_UPLOAD = "https://www.googleapis.com/upload/drive/v3";
  const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.file";
  const CONFIG_KEY = "financeflow.googleConfig";
  let accessToken = "";
  let tokenExpiresAt = 0;
  let connectedEmail = "";
  let tokenClient;
  let tokenClientId = "";
  let tokenRequest = null;
  let syncInProgress = false;
  let pollTimer;
  let pickerApiPromise;

  const emit = (name, detail) => window.dispatchEvent(new CustomEvent(name, { detail }));

  function getConfig() {
    try {
      const saved = JSON.parse(localStorage.getItem(CONFIG_KEY) || "null");
      if (saved) return {
        googleClientId: saved.googleClientId || "",
        googleApiKey: saved.googleApiKey || "",
        googleProjectNumber: saved.googleProjectNumber || ""
      };
    } catch { /* use the optional published config */ }
    const published = window.FINANCEFLOW_CONFIG || {};
    return {
      googleClientId: published.googleClientId || "",
      googleApiKey: published.googleApiKey || "",
      googleProjectNumber: published.googleProjectNumber || ""
    };
  }

  function saveConfig(values) {
    const config = {
      googleClientId: String(values.googleClientId || "").trim(),
      googleApiKey: String(values.googleApiKey || "").trim(),
      googleProjectNumber: String(values.googleProjectNumber || "").trim()
    };
    localStorage.setItem(CONFIG_KEY, JSON.stringify(config));
    if (tokenClientId && tokenClientId !== config.googleClientId) {
      accessToken = "";
      tokenExpiresAt = 0;
      connectedEmail = "";
      tokenClient = null;
      tokenClientId = "";
      stopAutoSync();
    }
    return config;
  }

  function hasConfig() {
    const config = getConfig();
    return Boolean(config.googleClientId && config.googleApiKey && config.googleProjectNumber);
  }

  function getConnection() {
    return {
      connected: Boolean(accessToken && tokenExpiresAt > Date.now()),
      email: connectedEmail,
      expiresAt: tokenExpiresAt,
      configured: hasConfig()
    };
  }

  function loadScript(src, marker) {
    if (marker && window[marker]) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const existing = [...document.scripts].find(script => script.src === src);
      if (existing) {
        existing.addEventListener("load", resolve, { once: true });
        existing.addEventListener("error", () => reject(new Error("Não foi possível carregar a biblioteca do Google.")), { once: true });
        if (marker && window[marker]) resolve();
        return;
      }
      const script = document.createElement("script");
      script.src = src;
      script.async = true;
      script.defer = true;
      script.onload = resolve;
      script.onerror = () => reject(new Error("Não foi possível carregar a biblioteca do Google. Verifique a conexão com a internet."));
      document.head.append(script);
    });
  }

  async function loadIdentity() {
    if (!window.google?.accounts?.oauth2) await loadScript("https://accounts.google.com/gsi/client");
    if (!window.google?.accounts?.oauth2) throw new Error("A autorização do Google não carregou. Recarregue a página e tente novamente.");
  }

  function makeTokenClient(config) {
    if (tokenClient && tokenClientId === config.googleClientId) return tokenClient;
    tokenClientId = config.googleClientId;
    tokenClient = google.accounts.oauth2.initTokenClient({
      client_id: config.googleClientId,
      scope: `openid email ${DRIVE_SCOPE}`,
      include_granted_scopes: true,
      callback: response => {
        if (response.error) {
          const reject = tokenRequest?.reject;
          tokenRequest = null;
          reject?.(new Error(response.error_description || "O Google não autorizou o acesso ao Drive."));
          return;
        }
        accessToken = response.access_token || "";
        tokenExpiresAt = Date.now() + Math.max(60, Number(response.expires_in || 3600)) * 1000;
        const resolve = tokenRequest?.resolve;
        tokenRequest = null;
        resolve?.(accessToken);
      },
      error_callback: error => {
        const reject = tokenRequest?.reject;
        tokenRequest = null;
        reject?.(new Error(error?.message || "A janela de autorização do Google foi fechada."));
      }
    });
    return tokenClient;
  }

  async function requestToken(prompt = "") {
    if (tokenRequest) return tokenRequest.promise;
    await loadIdentity();
    const config = getConfig();
    if (!config.googleClientId) throw new Error("Informe o ID do cliente OAuth nas configurações antes de conectar o Drive.");
    const client = makeTokenClient(config);
    let resolvePromise;
    let rejectPromise;
    const promise = new Promise((resolve, reject) => { resolvePromise = resolve; rejectPromise = reject; });
    tokenRequest = { promise, resolve: resolvePromise, reject: rejectPromise };
    try {
      client.requestAccessToken({ prompt });
    } catch (error) {
      tokenRequest = null;
      throw error;
    }
    return promise;
  }

  async function googleUserEmail() {
    const response = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
      headers: { Authorization: `Bearer ${accessToken}` }
    });
    if (!response.ok) return "";
    const profile = await response.json();
    return profile.email || "";
  }

  async function connect() {
    if (!hasConfig()) throw new Error("Preencha o ID OAuth, a chave da API e o número do projeto Google nas configurações.");
    await requestToken("select_account");
    connectedEmail = await googleUserEmail();
    startAutoSync();
    emit("financeflow:syncstatus", { state: "connected", message: connectedEmail ? `Drive conectado · ${connectedEmail}` : "Google Drive conectado" });
    return getConnection();
  }

  async function ensureToken(userInitiated) {
    if (accessToken && tokenExpiresAt > Date.now() + 90_000) return accessToken;
    accessToken = "";
    if (!userInitiated) return "";
    await requestToken("");
    if (!connectedEmail) connectedEmail = await googleUserEmail();
    return accessToken;
  }

  function apiErrorText(response, body) {
    const message = body?.error?.message;
    if (response.status === 401 || response.status === 403) {
      return message || "O Drive não autorizou esta pasta. Confirme o acesso à pasta compartilhada e conecte a conta novamente.";
    }
    if (response.status === 404) return "A pasta não foi encontrada ou deixou de estar compartilhada com esta conta.";
    return message || `O Google Drive respondeu com erro ${response.status}.`;
  }

  async function driveFetch(url, options = {}) {
    if (!accessToken || tokenExpiresAt <= Date.now()) throw new Error("Conecte sua conta Google para sincronizar o Drive.");
    const response = await fetch(url, {
      ...options,
      headers: { Authorization: `Bearer ${accessToken}`, ...(options.headers || {}) }
    });
    if (!response.ok) {
      let body = null;
      try { body = await response.clone().json(); } catch { /* Drive may return plain text */ }
      if (response.status === 401) {
        accessToken = "";
        tokenExpiresAt = 0;
        stopAutoSync();
        emit("financeflow:syncstatus", { state: "pending", message: "Reconecte sua conta Google para continuar sincronizando" });
      }
      throw new Error(apiErrorText(response, body));
    }
    return response;
  }

  async function createFolder() {
    if (!getConnection().connected) await connect();
    const response = await driveFetch(`${DRIVE_API}/files?supportsAllDrives=true&fields=id,name,mimeType`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "FinanceFlow compartilhado", mimeType: "application/vnd.google-apps.folder" })
    });
    const folder = await response.json();
    await FinanceData.updateDriveSettings({ folderId: folder.id, folderName: folder.name, clearKnownFiles: true });
    startAutoSync();
    emit("financeflow:folder", folder);
    await syncNow({ userInitiated: false, full: true });
    return folder;
  }

  function loadPickerApi() {
    if (pickerApiPromise) return pickerApiPromise;
    pickerApiPromise = (window.gapi?.load ? Promise.resolve() : loadScript("https://apis.google.com/js/api.js")).then(() => new Promise((resolve, reject) => {
      if (!window.gapi?.load) return reject(new Error("A janela para selecionar a pasta do Drive não carregou."));
      gapi.load("picker", { callback: resolve, onerror: () => reject(new Error("O seletor do Drive não carregou.")) });
    }));
    return pickerApiPromise;
  }

  async function chooseFolder() {
    if (!hasConfig()) throw new Error("Preencha as três credenciais do Google nas configurações.");
    await ensureToken(true);
    await loadPickerApi();
    const config = getConfig();
    return new Promise((resolve, reject) => {
      const view = new google.picker.DocsView(google.picker.ViewId.FOLDERS)
        .setIncludeFolders(true)
        .setSelectFolderEnabled(true);
      const picker = new google.picker.PickerBuilder()
        .addView(view)
        .setOAuthToken(accessToken)
        .setDeveloperKey(config.googleApiKey)
        .setAppId(config.googleProjectNumber)
        .setOrigin(window.location.protocol + "//" + window.location.host)
        .setCallback(async data => {
          if (data.action === google.picker.Action.CANCEL) return resolve(null);
          if (data.action !== google.picker.Action.PICKED || !data.docs?.[0]?.id) return;
          try {
            const response = await driveFetch(`${DRIVE_API}/files/${encodeURIComponent(data.docs[0].id)}?supportsAllDrives=true&fields=id,name,mimeType`, {});
            const folder = await response.json();
            if (folder.mimeType !== "application/vnd.google-apps.folder") throw new Error("Selecione uma pasta do Drive.");
            await FinanceData.updateDriveSettings({ folderId: folder.id, folderName: folder.name, clearKnownFiles: true });
            connectedEmail = connectedEmail || await googleUserEmail();
            startAutoSync();
            emit("financeflow:folder", folder);
            await syncNow({ userInitiated: false, full: true });
            resolve(folder);
          } catch (error) { reject(error); }
        })
        .build();
      picker.setVisible(true);
    });
  }

  async function listEventFiles(folderId) {
    const files = [];
    let pageToken = "";
    do {
      const parameters = new URLSearchParams({
        q: `'${folderId.replace(/'/g, "\\'")}' in parents and trashed = false and name contains 'financeflow-events-'`,
        pageSize: "1000",
        orderBy: "createdTime",
        includeItemsFromAllDrives: "true",
        supportsAllDrives: "true",
        fields: "nextPageToken,files(id,name,createdTime,size,mimeType)"
      });
      if (pageToken) parameters.set("pageToken", pageToken);
      const response = await driveFetch(`${DRIVE_API}/files?${parameters}`, {});
      const result = await response.json();
      files.push(...(result.files || []));
      pageToken = result.nextPageToken || "";
    } while (pageToken);
    return files;
  }

  async function uploadPacket(folderId, events) {
    const config = getConfig();
    const boundary = `financeflow_${crypto.randomUUID().replaceAll("-", "")}`;
    const filename = `financeflow-events-${Date.now()}-${crypto.randomUUID()}.json`;
    const packet = { format: "financeflow-events", schemaVersion: 1, events };
    const metadata = { name: filename, mimeType: "application/json", parents: [folderId] };
    const body = new Blob([
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n`,
      JSON.stringify(metadata),
      `\r\n--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n`,
      JSON.stringify(packet),
      `\r\n--${boundary}--`
    ]);
    const url = `${DRIVE_UPLOAD}/files?uploadType=multipart&supportsAllDrives=true&fields=id,name,createdTime`;
    const response = await driveFetch(url, {
      method: "POST",
      headers: { "Content-Type": `multipart/related; boundary=${boundary}`, "X-Goog-Upload-Protocol": "multipart" },
      body
    });
    const result = await response.json();
    await FinanceData.markUploaded(events.map(event => event.id), result.id);
    return result;
  }

  async function downloadPacket(file) {
    const response = await driveFetch(`${DRIVE_API}/files/${encodeURIComponent(file.id)}?supportsAllDrives=true&alt=media`, {});
    const text = await response.text();
    if (text.length > 20_000_000) throw new Error(`O arquivo ${file.name} é maior que o limite de sincronização.`);
    const packet = JSON.parse(text);
    if (packet.format !== "financeflow-events" || packet.schemaVersion !== 1 || !Array.isArray(packet.events)) {
      throw new Error(`O arquivo ${file.name} não é um pacote FinanceFlow compatível.`);
    }
    return packet.events;
  }

  async function syncNow({ userInitiated = true, full = false } = {}) {
    if (syncInProgress) return { busy: true };
    const local = FinanceData.snapshot();
    if (!local.drive.folderId) {
      if (userInitiated) throw new Error("Conecte o Google Drive e escolha uma pasta compartilhada nas configurações.");
      return { skipped: true };
    }
    const token = await ensureToken(userInitiated);
    if (!token) return { skipped: true, pending: local.pendingEvents.length };
    syncInProgress = true;
    emit("financeflow:syncstatus", { state: "busy", message: "Sincronizando com o Google Drive…" });
    try {
      let current = FinanceData.snapshot();
      for (let index = 0; index < current.pendingEvents.length; index += 12) {
        const packet = current.pendingEvents.slice(index, index + 12);
        await uploadPacket(current.drive.folderId, packet);
        current = FinanceData.snapshot();
        index = -12;
      }

      current = FinanceData.snapshot();
      const known = new Set(current.drive.knownFileIds);
      const files = await listEventFiles(current.drive.folderId);
      const newFiles = files.filter(file => !known.has(file.id));
      const importedEvents = [];
      for (let index = 0; index < newFiles.length; index += 6) {
        const batch = newFiles.slice(index, index + 6);
        const packets = await Promise.all(batch.map(async file => ({ file, events: await downloadPacket(file) })));
        for (const packet of packets) importedEvents.push(...packet.events);
      }
      await FinanceData.mergeRemoteEvents(importedEvents);
      await FinanceData.markFilesSeen(newFiles.map(file => file.id));
      const imported = importedEvents.length;
      const now = new Date().toISOString();
      await FinanceData.setLastSyncAt(now);
      const remaining = FinanceData.snapshot().pendingEvents.length;
      const message = remaining
        ? `Drive · ${remaining} alteração(ões) aguardando envio`
        : `Drive atualizado${connectedEmail ? ` · ${connectedEmail}` : ""}`;
      emit("financeflow:syncstatus", { state: remaining ? "pending" : "connected", message, imported, at: now });
      emit("financeflow:data", { imported, full });
      return { imported, pending: remaining, at: now };
    } catch (error) {
      emit("financeflow:syncstatus", { state: "error", message: error.message });
      throw error;
    } finally {
      syncInProgress = false;
    }
  }

  function startAutoSync() {
    stopAutoSync();
    pollTimer = window.setInterval(() => {
      if (accessToken && tokenExpiresAt > Date.now() + 30_000) {
        syncNow({ userInitiated: false }).catch(() => {});
      } else {
        emit("financeflow:syncstatus", { state: "pending", message: "Drive · reconecte para atualizar" });
      }
    }, 15_000);
  }

  function stopAutoSync() {
    if (pollTimer) window.clearInterval(pollTimer);
    pollTimer = null;
  }

  window.FinanceDrive = {
    getConfig, saveConfig, hasConfig, getConnection, connect,
    createFolder, chooseFolder, syncNow, startAutoSync, stopAutoSync
  };
})();
