"use strict";
const electron = require("electron");
const preload = require("@electron-toolkit/preload");
const api = {
  saveAudioFile: (audioBuffer) => electron.ipcRenderer.invoke("save-audio-file", audioBuffer),
  getPicovoiceKey: () => electron.ipcRenderer.invoke("get-picovoice-key"),
  wakeWord: {
    start: () => electron.ipcRenderer.invoke("wake-word:start"),
    stop: () => electron.ipcRenderer.invoke("wake-word:stop"),
    test: () => electron.ipcRenderer.invoke("wake-word:test"),
    // Returns a cleanup function to remove the listener
    onDetected: (callback) => {
      const listener = (_event) => {
        console.log("[Preload] wake-word:detected event received, calling callback");
        callback();
      };
      electron.ipcRenderer.on("wake-word:detected", listener);
      console.log("[Preload] Registered listener for wake-word:detected");
      return () => {
        console.log("[Preload] Removing listener for wake-word:detected");
        electron.ipcRenderer.removeListener("wake-word:detected", listener);
      };
    }
  }
};
if (process.contextIsolated) {
  try {
    electron.contextBridge.exposeInMainWorld("electron", preload.electronAPI);
    electron.contextBridge.exposeInMainWorld("api", api);
  } catch (error) {
    console.error(error);
  }
} else {
  window.electron = preload.electronAPI;
  window.api = api;
}
