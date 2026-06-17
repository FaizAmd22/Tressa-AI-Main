import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'

// Custom APIs for renderer
const api = {
  saveAudioFile: (audioBuffer: ArrayBuffer) => ipcRenderer.invoke('save-audio-file', audioBuffer),

  getPicovoiceKey: (): Promise<string> => ipcRenderer.invoke('get-picovoice-key'),

  wakeWord: {
    start: (): Promise<{ success: boolean; error?: string }> =>
      ipcRenderer.invoke('wake-word:start'),

    stop: (): Promise<{ success: boolean }> => ipcRenderer.invoke('wake-word:stop'),

    test: (): Promise<{ success: boolean; message?: string }> =>
      ipcRenderer.invoke('wake-word:test'),

    // Returns a cleanup function to remove the listener
    onDetected: (callback: () => void): (() => void) => {
      // Wrap callback agar bisa di-remove dengan benar
      const listener = (_event: Electron.IpcRendererEvent) => {
        console.log('[Preload] wake-word:detected event received, calling callback')
        callback()
      }

      // Register listener
      ipcRenderer.on('wake-word:detected', listener)
      console.log('[Preload] Registered listener for wake-word:detected')

      // Return cleanup function
      return () => {
        console.log('[Preload] Removing listener for wake-word:detected')
        ipcRenderer.removeListener('wake-word:detected', listener)
      }
    }
  }
}

// Use `contextBridge` APIs to expose Electron APIs to
// renderer only if context isolation is enabled, otherwise
// just add to the DOM global.
if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('electron', electronAPI)
    contextBridge.exposeInMainWorld('api', api)
  } catch (error) {
    console.error(error)
  }
} else {
  // @ts-ignore (define in dts)
  window.electron = electronAPI
  // @ts-ignore (define in dts)
  window.api = api
}
