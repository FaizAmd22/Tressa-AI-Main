import { ElectronAPI } from '@electron-toolkit/preload'

declare global {
  interface Window {
    electron: ElectronAPI
    api: {
      saveAudioFile: (audioBuffer: ArrayBuffer) => Promise<{
        success: boolean
        filePath?: string
        error?: string
      }>

      getPicovoiceKey: () => Promise<string>

      wakeWord: {
        start: () => Promise<{ success: boolean; error?: string }>
        stop: () => Promise<{ success: boolean }>
        test: () => Promise<{ success: boolean; message?: string }>
        onDetected: (callback: () => void) => () => void
      }
    }
  }
}
