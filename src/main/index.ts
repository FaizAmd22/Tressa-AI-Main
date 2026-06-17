import { app, shell, BrowserWindow, ipcMain, dialog, screen, protocol, net } from 'electron'
import { join } from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'
import { writeFile } from 'fs/promises'
import { pathToFileURL } from 'url'
import { existsSync } from 'fs'
import { Porcupine } from '@picovoice/porcupine-node'
import { PvRecorder } from '@picovoice/pvrecorder-node'
import dotenv from 'dotenv'
import { resolve } from 'path'

if (!app.isPackaged) {
  dotenv.config()
  console.log('[Env] Loaded from project root (dev mode)')
} else {
  const exeDir = process.cwd()
  const envPath = resolve(exeDir, '.env')
  const result = dotenv.config({ path: envPath })

  if (result.error) {
    console.log('[Env] No .env file found in app directory')
    console.log('[Env] Tried:', envPath)
  } else {
    console.log('[Env] Loaded from:', envPath)
  }
}

let porcupineInstance: Porcupine | null = null
let recorderInstance: PvRecorder | null = null
let isDetecting = false
let mainWindowRef: BrowserWindow | null = null

function getResourcePath(filename: string): string {
  return app.isPackaged
    ? join(process.resourcesPath, filename)
    : join(__dirname, '../../resources', filename)
}

async function startPorcupine(): Promise<void> {
  if (isDetecting) return

  const accessKey = process.env.VITE_PICOVOICE_KEY || process.env.PICOVOICE_KEY || ''
  console.log('[Porcupine] Access key loaded:', accessKey.substring(0, 10) + '...')

  if (!accessKey) {
    console.error('[Porcupine] Access key tidak ditemukan')
    return
  }

  const keywordPath = getResourcePath('Hai-Tressa_en_windows_v4_0_0.ppn')
  const modelPath = getResourcePath('model.pv')

  if (!existsSync(keywordPath)) {
    console.error(`[Porcupine] Keyword file tidak ditemukan: ${keywordPath}`)
    return
  }

  if (!existsSync(modelPath)) {
    console.error(`[Porcupine] Model file tidak ditemukan: ${modelPath}`)
    return
  }

  try {
    console.log('[Porcupine] Initializing with Node.js SDK...')
    console.log('[Porcupine] Checking audio devices...')
    const devices = PvRecorder.getAvailableDevices()
    devices.forEach((device, index) => {
      console.log(`  [${index}] ${device}`)
    })

    porcupineInstance = new Porcupine(accessKey, [keywordPath], [0.5], { modelPath })

    recorderInstance = new PvRecorder(porcupineInstance.frameLength, -1) // microphone device, -1 (default)
    recorderInstance.start()
    isDetecting = true

    console.log('[Porcupine] Listening for wake word...')

    const detect = async () => {
      let frameCount = 0
      while (isDetecting) {
        try {
          const pcm = await recorderInstance!.read()
          frameCount++

          if (frameCount % 100 === 0) {
            console.log(`[Porcupine] Processed ${frameCount} frames`)
          }

          const keywordIndex = porcupineInstance!.process(pcm)

          if (keywordIndex !== -1) {
            console.log('[Porcupine] WAKE WORD DETECTED!')

            if (mainWindowRef && !mainWindowRef.isDestroyed()) {
              console.log('[Porcupine] Sending event to renderer...')
              mainWindowRef.webContents.send('wake-word:detected')
              console.log('[Porcupine] Event sent!')
            } else {
              console.error('[Porcupine] Window is destroyed, cannot send event')
            }
          }
        } catch (err) {
          if (isDetecting) {
            console.error('[Porcupine] Error:', err)
          }
          break
        }
      }
    }

    detect()
  } catch (err) {
    console.error('[Porcupine] Init failed:', err)
    isDetecting = false
  }
}

function stopPorcupine(): void {
  isDetecting = false
  try {
    recorderInstance?.stop()
    recorderInstance?.release()
    porcupineInstance?.release()
  } catch (err) {
    console.error('[Porcupine] Error during cleanup:', err)
  }
  recorderInstance = null
  porcupineInstance = null
  console.log('[Porcupine] Stopped.')
}

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'app',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      allowServiceWorkers: true,
      corsEnabled: true,
      stream: true
    }
  }
])

function createWindow(): void {
  const { height: screenHeight } = screen.getPrimaryDisplay().workAreaSize

  // Create the browser window.
  const mainWindow = new BrowserWindow({
    width: 600,
    height: 1024,
    x: 0, // left
    y: Math.floor((screenHeight - 1024) / 2), // center vertical
    show: false,
    // autoHideMenuBar: true,
    // fullscreen: true,
    // kiosk: true,
    ...(process.platform === 'linux' ? { icon } : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      devTools: true,
      webSecurity: false,
      allowRunningInsecureContent: true
    }
  })

  mainWindowRef = mainWindow

  mainWindow.on('ready-to-show', () => {
    mainWindow.show()
  })

  mainWindow.on('closed', () => {
    mainWindowRef = null
    stopPorcupine()
  })

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  // HMR for renderer base on electron-vite cli.
  // Load the remote URL for development or the local html file for production.
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadURL('app://./index.html')
  }
}

// This method will be called when Electron has finished
// initialization and is ready to create browser windows.
// Some APIs can only be used after this event occurs.
app.whenReady().then(() => {
  // Set app user model id for windows
  electronApp.setAppUserModelId('com.electron')
  const rendererPath = join(__dirname, '../renderer')
  const asarPath = app.getAppPath() // ...resources/app.asar
  const unpackedPath = asarPath.replace('app.asar', 'app.asar.unpacked')
  const unpackedRendererPath = join(unpackedPath, 'out/renderer')

  // Default open or close DevTools by F12 in development
  // and ignore CommandOrControl + R in production.
  // see https://github.com/alex8088/electron-toolkit/tree/master/packages/utils
  protocol.handle('app', (request) => {
    const urlWithoutQuery = request.url.split('?')[0]
    const relativePath = decodeURIComponent(urlWithoutQuery.replace(/^app:\/\/\.\//, ''))
    const fileName = relativePath || 'index.html'

    const unpackedFilePath = join(unpackedRendererPath, fileName)
    if (existsSync(unpackedFilePath)) {
      console.log(`[Protocol] unpacked → ${unpackedFilePath}`)
      return net.fetch(pathToFileURL(unpackedFilePath).toString())
    }

    const asarFilePath = join(rendererPath, fileName)
    console.log(`[Protocol] asar → ${asarFilePath}`)
    return net.fetch(pathToFileURL(asarFilePath).toString())
  })

  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  // IPC test
  ipcMain.on('ping', () => console.log('pong'))

  ipcMain.handle('get-picovoice-key', () => {
    return process.env.VITE_PICOVOICE_KEY || ''
  })

  ipcMain.handle('wake-word:start', async () => {
    try {
      console.log('[IPC] wake-word:start received')
      await startPorcupine()
      return { success: true }
    } catch (err) {
      console.error('[IPC] Start error:', err)
      return { success: false, error: String(err) }
    }
  })

  ipcMain.handle('wake-word:stop', () => {
    stopPorcupine()
    return { success: true }
  })

  // Test wake word
  ipcMain.handle('wake-word:test', () => {
    console.log('[IPC] Test handler called, sending test event...')
    if (mainWindowRef && !mainWindowRef.isDestroyed()) {
      mainWindowRef.webContents.send('wake-word:detected')
      return { success: true, message: 'Test event sent' }
    }
    return { success: false, message: 'No window available' }
  })

  // IPC handler for saving audio file
  ipcMain.handle('save-audio-file', async (_event, audioBuffer: ArrayBuffer) => {
    try {
      const { filePath } = await dialog.showSaveDialog({
        title: 'Save Audio Recording',
        defaultPath: `recording-${Date.now()}.webm`,
        filters: [
          { name: 'Audio Files', extensions: ['webm', 'wav'] },
          { name: 'All Files', extensions: ['*'] }
        ]
      })

      if (filePath) {
        await writeFile(filePath, Buffer.from(audioBuffer))
        return { success: true, filePath }
      }
      return { success: false, error: 'No file path selected' }
    } catch (error) {
      console.error('Error saving audio file:', error)
      return { success: false, error: error instanceof Error ? error.message : String(error) }
    }
  })

  createWindow()

  app.on('activate', function () {
    // On macOS it's common to re-create a window in the app when the
    // dock icon is clicked and there are no other windows open.
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

// Quit when all windows are closed, except on macOS. There, it's common
// for applications and their menu bar to stay active until the user quits
// explicitly with Cmd + Q.
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

// In this file you can include the rest of your app's specific main process
// code. You can also put them in separate files and require them here.
