(() => {
  "use strict";

  const state = { installPrompt: null, registration: null, desktop: false, updateAvailable: false, updateDownloaded: false, checking: false };
  const version = window.FINANCEFLOW_CONFIG?.appVersion || "0.1.0-beta.1";

  function showStatus(message, isError = false) {
    const status = document.getElementById("appUpdateStatus");
    if (status) {
      status.textContent = message;
      status.classList.toggle("red-text", isError);
    }
  }

  function refreshUI() {
    const installButton = document.getElementById("installAppButton");
    const checkButton = document.getElementById("checkAppUpdatesButton");
    const downloadButton = document.getElementById("downloadAppUpdateButton");
    const applyButton = document.getElementById("applyAppUpdateButton");
    const installed = window.matchMedia?.("(display-mode: standalone)").matches || window.navigator.standalone === true;
    if (installButton) installButton.hidden = state.desktop || installed;
    if (checkButton) checkButton.hidden = state.desktop && !window.FinanceFlowDesktop;
    if (downloadButton) downloadButton.hidden = !state.desktop || !state.updateAvailable || state.updateDownloaded;
    if (applyButton) applyButton.hidden = state.desktop ? !state.updateDownloaded : !state.updateAvailable;
    if (!state.desktop && state.updateAvailable) showStatus("Há uma atualização pronta. Use ‘Reiniciar e atualizar’ para aplicá-la.");
  }

  function onDesktopUpdate(status) {
    if (!status) return;
    state.checking = status.state === "checking";
    state.updateAvailable = status.state === "available" || status.state === "downloading" || status.state === "downloaded";
    state.updateDownloaded = status.state === "downloaded";
    const messages = {
      checking: "Procurando uma versão mais recente…",
      available: `Versão ${status.version || "nova"} disponível. Baixe para atualizar o FinanceFlow.`,
      downloading: `Baixando atualização${status.percent != null ? ` · ${Math.round(status.percent)}%` : "…"}`,
      downloaded: `A versão ${status.version || "nova"} está pronta para instalar.`,
      "not-available": `Você já está usando a versão mais recente (${version}).`,
      error: status.message || "Não foi possível verificar atualizações. Confira sua conexão e tente novamente."
    };
    showStatus(messages[status.state] || status.message || "Atualizador pronto.", status.state === "error");
    refreshUI();
  }

  async function applyWebUpdate() {
    const registration = state.registration || await navigator.serviceWorker?.getRegistration();
    if (!registration?.waiting) {
      showStatus("Nenhuma atualização pronta para instalar.");
      return;
    }
    showStatus("Aplicando atualização e reiniciando o FinanceFlow…");
    navigator.serviceWorker.addEventListener("controllerchange", () => location.reload(), { once: true });
    registration.waiting.postMessage({ type: "SKIP_WAITING" });
  }

  async function install() {
    if (!state.installPrompt) {
      showStatus("Para instalar, use o menu do navegador e escolha ‘Instalar FinanceFlow’ ou ‘Adicionar à tela inicial’.");
      return;
    }
    state.installPrompt.prompt();
    const choice = await state.installPrompt.userChoice;
    state.installPrompt = null;
    refreshUI();
    showStatus(choice.outcome === "accepted" ? "Instalação iniciada. Abra o FinanceFlow pelo ícone do dispositivo." : "Instalação cancelada. Você pode tentar novamente pelo menu do navegador.");
  }

  async function checkForUpdates() {
    if (state.desktop && window.FinanceFlowDesktop) {
      showStatus("Verificando atualizações do FinanceFlow…");
      try { await window.FinanceFlowDesktop.checkForUpdates(); }
      catch (error) { showStatus(error.message || "Falha ao verificar atualizações.", true); }
      return;
    }
    if (!("serviceWorker" in navigator)) {
      showStatus("Atualizações web estão disponíveis quando você abre o FinanceFlow com internet.", true);
      return;
    }
    try {
      state.registration = state.registration || await navigator.serviceWorker.getRegistration();
      if (!state.registration) state.registration = await navigator.serviceWorker.register("./service-worker.js", { scope: "./" });
      await state.registration.update();
      if (state.registration.waiting) {
        state.updateAvailable = true;
        showStatus("Há uma atualização pronta. Recarregue o FinanceFlow para aplicá-la.");
      } else if (state.registration.installing) {
        showStatus("A nova versão está sendo preparada. Você poderá aplicá-la quando o download terminar.");
      } else {
        showStatus(`Você já está usando a versão mais recente (${version}).`);
      }
      refreshUI();
    } catch (error) { showStatus(error.message || "Não foi possível verificar atualizações.", true); }
  }

  async function downloadUpdate() {
    if (!window.FinanceFlowDesktop) return;
    showStatus("Iniciando o download da atualização…");
    try { await window.FinanceFlowDesktop.downloadUpdate(); }
    catch (error) { showStatus(error.message || "Não foi possível baixar a atualização.", true); }
  }

  async function applyUpdate() {
    if (state.desktop && window.FinanceFlowDesktop) {
      await window.FinanceFlowDesktop.installUpdate();
      return;
    }
    await applyWebUpdate();
  }

  window.addEventListener("beforeinstallprompt", event => {
    event.preventDefault();
    state.installPrompt = event;
    refreshUI();
  });
  window.addEventListener("appinstalled", () => {
    state.installPrompt = null;
    showStatus("FinanceFlow instalado neste dispositivo.");
    refreshUI();
  });

  async function init() {
    const desktop = window.FinanceFlowDesktop;
    if (desktop) {
      state.desktop = true;
      try {
        const installedVersion = await desktop.getVersion();
        const versionLabel = document.getElementById("appVersionLabel");
        if (versionLabel) versionLabel.textContent = `Versão ${installedVersion} · 0.1 BETA`;
        desktop.onUpdateStatus(onDesktopUpdate);
      } catch { /* the web app stays usable if the desktop bridge is unavailable */ }
      refreshUI();
      return;
    }
    if (!("serviceWorker" in navigator) || !window.isSecureContext) return;
    try {
      state.registration = await navigator.serviceWorker.register("./service-worker.js", { scope: "./" });
      if (state.registration.waiting) {
        state.updateAvailable = true;
        showStatus("Há uma atualização pronta. Use 'Reiniciar e atualizar' para aplicá-la.");
      }
      state.registration.addEventListener("updatefound", () => {
        const worker = state.registration.installing;
        worker?.addEventListener("statechange", () => {
          if (worker.state === "installed" && navigator.serviceWorker.controller) {
            state.updateAvailable = true;
            showStatus("Uma nova versão está pronta. Verifique atualizações para aplicá-la.");
            refreshUI();
          }
        });
      });
      window.addEventListener("focus", () => state.registration?.update().catch(() => {}));
    } catch { /* PWA installation is optional; normal browser use remains available */ }
    refreshUI();
  }

  window.FinanceFlowInstaller = { refreshUI, install, checkForUpdates, downloadUpdate, applyUpdate };
  init();
})();
