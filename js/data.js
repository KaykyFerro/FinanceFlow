(() => {
  "use strict";

  const DB_NAME = "FinanceFlowLocal";
  const DB_VERSION = 1;
  const OBJECT_STORE = "app";
  const STATE_KEY = "main";
  const ENTITY_TYPES = ["store", "account", "category", "budget", "transaction", "product", "stockMovement", "purchase"];
  let databasePromise;
  let stateCache;
  let writeQueue = Promise.resolve();

  const makeId = () => crypto.randomUUID ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  const copy = value => value == null ? value : JSON.parse(JSON.stringify(value));

  function emptyState() {
    return {
      schemaVersion: 1,
      actorId: makeId(),
      activeStoreId: "",
      entities: Object.fromEntries(ENTITY_TYPES.map(type => [type, {}])),
      pendingEvents: [],
      seenEventIds: [],
      drive: { folderId: "", folderName: "", knownFileIds: [], lastSyncAt: "" },
      updatedAt: new Date().toISOString()
    };
  }

  function openDatabase() {
    if (databasePromise) return databasePromise;
    databasePromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains(OBJECT_STORE)) request.result.createObjectStore(OBJECT_STORE);
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error("Não foi possível abrir o armazenamento local."));
    });
    return databasePromise;
  }

  async function readStoredState() {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const request = db.transaction(OBJECT_STORE, "readonly").objectStore(OBJECT_STORE).get(STATE_KEY);
      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => reject(request.error || new Error("Não foi possível ler os dados locais."));
    });
  }

  async function writeStoredState(value) {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(OBJECT_STORE, "readwrite");
      tx.objectStore(OBJECT_STORE).put(value, STATE_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error("Não foi possível salvar os dados locais."));
      tx.onabort = () => reject(tx.error || new Error("O salvamento local foi interrompido."));
    });
  }

  async function init() {
    if (typeof indexedDB === "undefined") throw new Error("Este navegador não oferece o armazenamento local necessário.");
    if (!stateCache) {
      const stored = await readStoredState();
      stateCache = stored && stored.schemaVersion === 1 ? stored : emptyState();
      if (!stored || stored.schemaVersion !== 1) await writeStoredState(stateCache);
    }
    // Old JWT values are no longer used. Removing the tokens does not touch any store data.
    for (const key of ["financeflow.accessToken", "financeflow.refreshToken", "financeflow.accounts", "financeflow.activeAccountId"]) {
      localStorage.removeItem(key);
    }
    return snapshot();
  }

  function snapshot() {
    if (!stateCache) throw new Error("O armazenamento ainda não foi inicializado.");
    return copy(stateCache);
  }

  function eventVersion(event) {
    return { at: event.createdAt, actorId: event.actorId, id: event.id };
  }

  function compareVersions(a, b) {
    if (!b) return 1;
    const timeDiff = Date.parse(a.at || 0) - Date.parse(b.at || 0);
    if (timeDiff !== 0) return timeDiff;
    const actorDiff = String(a.actorId || "").localeCompare(String(b.actorId || ""));
    return actorDiff || String(a.id || "").localeCompare(String(b.id || ""));
  }

  function validEvent(event) {
    return event && typeof event === "object" &&
      typeof event.id === "string" && event.id.length < 100 &&
      ENTITY_TYPES.includes(event.entityType) &&
      typeof event.entityId === "string" && event.entityId.length < 100 &&
      typeof event.storeId === "string" && event.storeId.length < 100 &&
      (event.action === "upsert" || event.action === "delete") &&
      event.payload && typeof event.payload === "object" && !Array.isArray(event.payload) &&
      typeof event.createdAt === "string" && typeof event.actorId === "string";
  }

  function applyEvents(target, events) {
    const seen = new Set(target.seenEventIds);
    const accepted = [];
    for (const event of events) {
      if (!validEvent(event) || seen.has(event.id)) continue;
      seen.add(event.id);
      accepted.push(event);
    }
    accepted.sort((a, b) => compareVersions(eventVersion(a), eventVersion(b)));
    for (const event of accepted) {
      const bucket = target.entities[event.entityType];
      const current = bucket[event.entityId] || { id: event.entityId, storeId: event.storeId, _fieldVersions: {} };
      const version = eventVersion(event);
      const next = { ...current, _fieldVersions: { ...(current._fieldVersions || {}) }, id: event.entityId, storeId: event.storeId };
      if (event.action === "delete") {
        if (compareVersions(version, next._tombstoneVersion) >= 0) {
          next._deleted = true;
          next._tombstoneVersion = version;
        }
      } else {
        for (const [key, value] of Object.entries(event.payload)) {
          if (key.startsWith("_") || key === "id" || key === "storeId") continue;
          if (compareVersions(version, next._fieldVersions[key]) >= 0) {
            next[key] = copy(value);
            next._fieldVersions[key] = version;
          }
        }
        if (compareVersions(version, next._tombstoneVersion) >= 0) next._deleted = false;
      }
      if (compareVersions(version, next._version) > 0) next._version = version;
      bucket[event.entityId] = next;
    }
    target.seenEventIds = [...seen];
    return accepted;
  }

  function enqueueWrite(operation) {
    writeQueue = writeQueue.then(async () => {
      if (!stateCache) await init();
      await operation(stateCache);
      stateCache.updatedAt = new Date().toISOString();
      await writeStoredState(stateCache);
    });
    return writeQueue.then(snapshot);
  }

  function createEvent(target, spec, now) {
    return {
      id: makeId(),
      actorId: target.actorId,
      createdAt: now,
      entityType: spec.entityType,
      entityId: String(spec.entityId || spec.payload?.id || ""),
      storeId: String(spec.storeId || spec.payload?.storeId || ""),
      action: spec.action || "upsert",
      payload: copy(spec.payload || {})
    };
  }

  async function commit(specs) {
    if (!Array.isArray(specs) || specs.length === 0) return snapshot();
    return enqueueWrite(target => {
      const now = new Date().toISOString();
      const events = specs.map(spec => createEvent(target, spec, now));
      applyEvents(target, events);
      target.pendingEvents.push(...events);
    });
  }

  async function mergeRemoteEvents(events) {
    return enqueueWrite(target => { applyEvents(target, Array.isArray(events) ? events : []); });
  }

  async function markUploaded(eventIds, fileId) {
    const ids = new Set(eventIds);
    return enqueueWrite(target => {
      target.pendingEvents = target.pendingEvents.filter(event => !ids.has(event.id));
      if (fileId && !target.drive.knownFileIds.includes(fileId)) target.drive.knownFileIds.push(fileId);
    });
  }

  async function markFileSeen(fileId) {
    if (!fileId) return snapshot();
    return enqueueWrite(target => {
      if (!target.drive.knownFileIds.includes(fileId)) target.drive.knownFileIds.push(fileId);
    });
  }

  async function markFilesSeen(fileIds) {
    const ids = Array.isArray(fileIds) ? fileIds.filter(Boolean) : [];
    if (!ids.length) return snapshot();
    return enqueueWrite(target => {
      const known = new Set(target.drive.knownFileIds);
      for (const id of ids) known.add(id);
      target.drive.knownFileIds = [...known];
    });
  }

  async function updateDriveSettings(values) {
    return enqueueWrite(target => {
      target.drive.folderId = values.folderId || "";
      target.drive.folderName = values.folderName || "";
      if (values.lastSyncAt) target.drive.lastSyncAt = values.lastSyncAt;
      if (values.clearKnownFiles) target.drive.knownFileIds = [];
    });
  }

  async function setLastSyncAt(value) {
    return enqueueWrite(target => { target.drive.lastSyncAt = value || new Date().toISOString(); });
  }

  async function setActiveStore(storeId) {
    return enqueueWrite(target => { target.activeStoreId = storeId || ""; });
  }

  function rows(source, entityType, storeId, includeDeleted = false) {
    return Object.values(source.entities[entityType] || {}).filter(item =>
      item.storeId === storeId && (includeDeleted || !item._deleted));
  }

  function allRows(source, entityType, includeDeleted = false) {
    return Object.values(source.entities[entityType] || {}).filter(item => includeDeleted || !item._deleted);
  }

  function stockOnHand(source, productId) {
    const product = source.entities.product[productId];
    if (!product || product._deleted) return 0;
    const changes = rows(source, "stockMovement", product.storeId)
      .filter(movement => movement.productId === productId)
      .reduce((sum, movement) => sum + Number(movement.quantityDelta || 0), 0);
    return Number(product.openingStock || 0) + changes;
  }

  function accountBalance(source, account) {
    return Number(account.openingBalance || 0) + rows(source, "transaction", account.storeId)
      .filter(tx => tx.accountId === account.id && tx.type !== "Transfer")
      .reduce((sum, tx) => sum + (tx.type === "Income" ? 1 : -1) * Number(tx.amount || 0), 0);
  }

  function backupSnapshot(source) {
    return {
      format: "financeflow-backup",
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      entities: source.entities
    };
  }

  async function importBackup(backup) {
    if (!backup || backup.format !== "financeflow-backup" || backup.schemaVersion !== 1 || !backup.entities) {
      throw new Error("O arquivo não é um backup FinanceFlow compatível.");
    }
    const specs = [];
    for (const type of ENTITY_TYPES) {
      const bucket = backup.entities[type] || {};
      for (const row of Object.values(bucket)) {
        if (!row || !row.id || !row.storeId) continue;
        const payload = copy(row);
        delete payload._version;
        delete payload._fieldVersions;
        delete payload._tombstoneVersion;
        delete payload._deleted;
        specs.push({ entityType: type, entityId: row.id, storeId: row.storeId, action: row._deleted ? "delete" : "upsert", payload });
      }
    }
    return commit(specs);
  }

  window.FinanceData = {
    init, snapshot, commit, mergeRemoteEvents, markUploaded, markFileSeen, markFilesSeen,
    updateDriveSettings, setLastSyncAt, setActiveStore, rows, allRows,
    stockOnHand, accountBalance, backupSnapshot, importBackup, makeId
  };
})();
