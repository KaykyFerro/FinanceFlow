"use strict";

const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("FinanceFlowDesktop", {
  getVersion: () => ipcRenderer.invoke("financeflow:app-version"),
  checkForUpdates: () => ipcRenderer.invoke("financeflow:update-check"),
  downloadUpdate: () => ipcRenderer.invoke("financeflow:update-download"),
  installUpdate: () => ipcRenderer.invoke("financeflow:update-install"),
  onUpdateStatus: callback => {
    if (typeof callback !== "function") return () => {};
    const listener = (_event, status) => callback(status);
    ipcRenderer.on("financeflow:update-status", listener);
    return () => ipcRenderer.removeListener("financeflow:update-status", listener);
  }
});
