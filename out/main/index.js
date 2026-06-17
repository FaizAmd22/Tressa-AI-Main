"use strict";
const electron = require("electron");
const path = require("path");
const utils = require("@electron-toolkit/utils");
const promises = require("fs/promises");
const url = require("url");
const fs = require("fs");
const porcupineNode = require("@picovoice/porcupine-node");
const pvrecorderNode = require("@picovoice/pvrecorder-node");
const dotenv = require("dotenv");
const icon = path.join(__dirname, "../../resources/icon.png");
if (!electron.app.isPackaged) {
  dotenv.config();
  console.log("[Env] Loaded from project root (dev mode)");
} else {
  const exeDir = process.cwd();
  const envPath = path.resolve(exeDir, ".env");
  const result = dotenv.config({ path: envPath });
  if (result.error) {
    console.log("[Env] No .env file found in app directory");
    console.log("[Env] Tried:", envPath);
  } else {
    console.log("[Env] Loaded from:", envPath);
  }
}
let porcupineInstance = null;
let recorderInstance = null;
let isDetecting = false;
let mainWindowRef = null;
function getResourcePath(filename) {
  return electron.app.isPackaged ? path.join(process.resourcesPath, filename) : path.join(__dirname, "../../resources", filename);
}
async function startPorcupine() {
  if (isDetecting) return;
  const accessKey = process.env.VITE_PICOVOICE_KEY || process.env.PICOVOICE_KEY || "";
  console.log("[Porcupine] Access key loaded:", accessKey.substring(0, 10) + "...");
  if (!accessKey) {
    console.error("[Porcupine] Access key tidak ditemukan");
    return;
  }
  const keywordPath = getResourcePath("Hai-Tressa_en_windows_v4_0_0.ppn");
  const modelPath = getResourcePath("model.pv");
  if (!fs.existsSync(keywordPath)) {
    console.error(`[Porcupine] Keyword file tidak ditemukan: ${keywordPath}`);
    return;
  }
  if (!fs.existsSync(modelPath)) {
    console.error(`[Porcupine] Model file tidak ditemukan: ${modelPath}`);
    return;
  }
  try {
    console.log("[Porcupine] Initializing with Node.js SDK...");
    console.log("[Porcupine] Checking audio devices...");
    const devices = pvrecorderNode.PvRecorder.getAvailableDevices();
    devices.forEach((device, index) => {
      console.log(`  [${index}] ${device}`);
    });
    porcupineInstance = new porcupineNode.Porcupine(accessKey, [keywordPath], [0.5], { modelPath });
    recorderInstance = new pvrecorderNode.PvRecorder(porcupineInstance.frameLength, -1);
    recorderInstance.start();
    isDetecting = true;
    console.log("[Porcupine] Listening for wake word...");
    const detect = async () => {
      let frameCount = 0;
      while (isDetecting) {
        try {
          const pcm = await recorderInstance.read();
          frameCount++;
          if (frameCount % 100 === 0) {
            console.log(`[Porcupine] Processed ${frameCount} frames`);
          }
          const keywordIndex = porcupineInstance.process(pcm);
          if (keywordIndex !== -1) {
            console.log("[Porcupine] WAKE WORD DETECTED!");
            if (mainWindowRef && !mainWindowRef.isDestroyed()) {
              console.log("[Porcupine] Sending event to renderer...");
              mainWindowRef.webContents.send("wake-word:detected");
              console.log("[Porcupine] Event sent!");
            } else {
              console.error("[Porcupine] Window is destroyed, cannot send event");
            }
          }
        } catch (err) {
          if (isDetecting) {
            console.error("[Porcupine] Error:", err);
          }
          break;
        }
      }
    };
    detect();
  } catch (err) {
    console.error("[Porcupine] Init failed:", err);
    isDetecting = false;
  }
}
function stopPorcupine() {
  isDetecting = false;
  try {
    recorderInstance?.stop();
    recorderInstance?.release();
    porcupineInstance?.release();
  } catch (err) {
    console.error("[Porcupine] Error during cleanup:", err);
  }
  recorderInstance = null;
  porcupineInstance = null;
  console.log("[Porcupine] Stopped.");
}
electron.protocol.registerSchemesAsPrivileged([
  {
    scheme: "app",
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      allowServiceWorkers: true,
      corsEnabled: true,
      stream: true
    }
  }
]);
function createWindow() {
  const { height: screenHeight } = electron.screen.getPrimaryDisplay().workAreaSize;
  const mainWindow = new electron.BrowserWindow({
    width: 600,
    height: 1024,
    x: 0,
    // left
    y: Math.floor((screenHeight - 1024) / 2),
    // center vertical
    show: false,
    // autoHideMenuBar: true,
    // fullscreen: true,
    // kiosk: true,
    ...process.platform === "linux" ? { icon } : {},
    webPreferences: {
      preload: path.join(__dirname, "../preload/index.js"),
      sandbox: false,
      devTools: true,
      webSecurity: false,
      allowRunningInsecureContent: true
    }
  });
  mainWindowRef = mainWindow;
  mainWindow.on("ready-to-show", () => {
    mainWindow.show();
  });
  mainWindow.on("closed", () => {
    mainWindowRef = null;
    stopPorcupine();
  });
  mainWindow.webContents.setWindowOpenHandler((details) => {
    electron.shell.openExternal(details.url);
    return { action: "deny" };
  });
  if (utils.is.dev && process.env["ELECTRON_RENDERER_URL"]) {
    mainWindow.loadURL(process.env["ELECTRON_RENDERER_URL"]);
  } else {
    mainWindow.loadURL("app://./index.html");
  }
}
electron.app.whenReady().then(() => {
  utils.electronApp.setAppUserModelId("com.electron");
  const rendererPath = path.join(__dirname, "../renderer");
  const asarPath = electron.app.getAppPath();
  const unpackedPath = asarPath.replace("app.asar", "app.asar.unpacked");
  const unpackedRendererPath = path.join(unpackedPath, "out/renderer");
  electron.protocol.handle("app", (request) => {
    const urlWithoutQuery = request.url.split("?")[0];
    const relativePath = decodeURIComponent(urlWithoutQuery.replace(/^app:\/\/\.\//, ""));
    const fileName = relativePath || "index.html";
    const unpackedFilePath = path.join(unpackedRendererPath, fileName);
    if (fs.existsSync(unpackedFilePath)) {
      console.log(`[Protocol] unpacked → ${unpackedFilePath}`);
      return electron.net.fetch(url.pathToFileURL(unpackedFilePath).toString());
    }
    const asarFilePath = path.join(rendererPath, fileName);
    console.log(`[Protocol] asar → ${asarFilePath}`);
    return electron.net.fetch(url.pathToFileURL(asarFilePath).toString());
  });
  electron.app.on("browser-window-created", (_, window) => {
    utils.optimizer.watchWindowShortcuts(window);
  });
  electron.ipcMain.on("ping", () => console.log("pong"));
  electron.ipcMain.handle("get-picovoice-key", () => {
    return process.env.VITE_PICOVOICE_KEY || "";
  });
  electron.ipcMain.handle("wake-word:start", async () => {
    try {
      console.log("[IPC] wake-word:start received");
      await startPorcupine();
      return { success: true };
    } catch (err) {
      console.error("[IPC] Start error:", err);
      return { success: false, error: String(err) };
    }
  });
  electron.ipcMain.handle("wake-word:stop", () => {
    stopPorcupine();
    return { success: true };
  });
  electron.ipcMain.handle("wake-word:test", () => {
    console.log("[IPC] Test handler called, sending test event...");
    if (mainWindowRef && !mainWindowRef.isDestroyed()) {
      mainWindowRef.webContents.send("wake-word:detected");
      return { success: true, message: "Test event sent" };
    }
    return { success: false, message: "No window available" };
  });
  electron.ipcMain.handle("save-audio-file", async (_event, audioBuffer) => {
    try {
      const { filePath } = await electron.dialog.showSaveDialog({
        title: "Save Audio Recording",
        defaultPath: `recording-${Date.now()}.webm`,
        filters: [
          { name: "Audio Files", extensions: ["webm", "wav"] },
          { name: "All Files", extensions: ["*"] }
        ]
      });
      if (filePath) {
        await promises.writeFile(filePath, Buffer.from(audioBuffer));
        return { success: true, filePath };
      }
      return { success: false, error: "No file path selected" };
    } catch (error) {
      console.error("Error saving audio file:", error);
      return { success: false, error: error instanceof Error ? error.message : String(error) };
    }
  });
  createWindow();
  electron.app.on("activate", function() {
    if (electron.BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});
electron.app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    electron.app.quit();
  }
});
