"use strict";

const { app, BrowserWindow, ipcMain, shell } = require("electron");
const { autoUpdater } = require("electron-updater");
const path = require("node:path");

const APP_URL = "https://kaykyferro.github.io/FinanceFlow/";
const APP_ORIGIN = new URL(APP_URL).origin;
const EXTERNAL_HOSTS = new Set(["drive.google.com", "github.com"]);
let mainWindow;

function openExternalIfAllowed(url) {
  try {
    const target = new URL(url);
    if (target.protocol === "https:" && EXTERNAL_HOSTS.has(target.hostname)) shell.openExternal(target.href).catch(() => {});
  } catch { /* ignore malformed or untrusted targets */ }
}

app.setAppUserModelId("br.com.financeflow.desktop");
autoUpdater.autoDownload = false;
autoUpdater.autoInstallOnAppQuit = true;
autoUpdater.allowPrerelease = true;

function sendUpdateStatus(status) {
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send("financeflow:update-status", status);
}

function assertTrustedSender(event) {
  const senderUrl = event.senderFrame?.url || event.sender.getURL();
  if (new URL(senderUrl).origin !== APP_ORIGIN) throw new Error("Solicitação recusada para uma origem desconhecida.");
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 900,
    minHeight: 640,
    backgroundColor: "#111916",
    autoHideMenuBar: true,
    icon: path.join(__dirname, "..", "frontend", "assets", "financeflow-icon.ico"),
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    let target;
    try { target = new URL(url); } catch { return { action: "deny" }; }
    if (target.origin === APP_ORIGIN || target.hostname === "accounts.google.com" || target.hostname.endsWith(".googleusercontent.com")) return { action: "allow" };
    openExternalIfAllowed(target.href);
    return { action: "deny" };
  });
  mainWindow.webContents.on("will-navigate", (event, url) => {
    let target;
    try { target = new URL(url); } catch { event.preventDefault(); return; }
    if (target.origin === APP_ORIGIN) return;
    event.preventDefault();
    openExternalIfAllowed(target.href);
  });
  mainWindow.loadURL(APP_URL);
  mainWindow.on("closed", () => { mainWindow = null; });
}

ipcMain.handle("financeflow:app-version", event => {
  assertTrustedSender(event);
  return app.getVersion();
});
ipcMain.handle("financeflow:update-check", async event => {
  assertTrustedSender(event);
  if (!app.isPackaged) return { state: "not-available", version: app.getVersion() };
  sendUpdateStatus({ state: "checking" });
  await autoUpdater.checkForUpdates();
  return { state: "checking" };
});
ipcMain.handle("financeflow:update-download", async event => {
  assertTrustedSender(event);
  if (!app.isPackaged) throw new Error("Atualizações estão disponíveis no instalador publicado.");
  await autoUpdater.downloadUpdate();
  return { state: "downloading" };
});
ipcMain.handle("financeflow:update-install", event => {
  assertTrustedSender(event);
  if (!app.isPackaged) return false;
  autoUpdater.quitAndInstall(false, true);
  return true;
});

autoUpdater.on("checking-for-update", () => sendUpdateStatus({ state: "checking" }));
autoUpdater.on("update-available", info => sendUpdateStatus({ state: "available", version: info.version }));
autoUpdater.on("update-not-available", info => sendUpdateStatus({ state: "not-available", version: info.version }));
autoUpdater.on("download-progress", progress => sendUpdateStatus({ state: "downloading", percent: progress.percent }));
autoUpdater.on("update-downloaded", info => sendUpdateStatus({ state: "downloaded", version: info.version }));
autoUpdater.on("error", error => sendUpdateStatus({ state: "error", message: error.message }));

app.whenReady().then(() => {
  createWindow();
  if (app.isPackaged) setTimeout(() => autoUpdater.checkForUpdates().catch(error => sendUpdateStatus({ state: "error", message: error.message })), 12_000);
  app.on("activate", () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});

app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });
