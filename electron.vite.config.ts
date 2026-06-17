import { resolve } from 'path'
import { defineConfig, externalizeDepsPlugin } from 'electron-vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  main: {
    plugins: [externalizeDepsPlugin()]
  },
  preload: {
    plugins: [externalizeDepsPlugin()]
  },
  renderer: {
    base: './',
    resolve: {
      alias: {
        '@renderer': resolve(__dirname, 'src/renderer/src')
      }
    },
    plugins: [react()],
    optimizeDeps: {
      exclude: ['@picovoice/porcupine-react', '@picovoice/porcupine-web']
    },
    build: {
      assetsInlineLimit: 0,
      rollupOptions: {
        output: {
          assetFileNames: (assetInfo) => {
            if (
              assetInfo.name?.endsWith('.wasm') ||
              assetInfo.name?.endsWith('.mp4') ||
              assetInfo.name?.endsWith('.webm') ||
              assetInfo.name?.endsWith('.ppn') ||
              assetInfo.name?.endsWith('.pv')
            ) {
              return 'assets/[name][extname]'
            }
            return 'assets/[name]-[hash][extname]'
          }
        }
      }
    }
  }
})
