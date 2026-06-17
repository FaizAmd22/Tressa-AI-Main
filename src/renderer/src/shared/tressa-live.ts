export interface EventListenerData {
  [key: string]: any
}

export class TressaLive {
  private socketUrl: string | null = null
  private socket: WebSocket | null = null
  private eventHandlers: Map<string, Set<(data: EventListenerData) => void>> = new Map()
  private messageHandler: ((event: MessageEvent) => void) | null = null
  private mediaStream: MediaStream | null = null
  private audioContext: AudioContext | null = null
  private audioWorkletNode: AudioWorkletNode | null = null
  private audioSource: MediaStreamAudioSourceNode | null = null

  constructor(socketUrl: string) {
    this.socketUrl = socketUrl
    this.connect()
    this.setupListeners()
    this.initMediaStream()
  }

  private setupListeners() {
    if (!this.socket) return

    this.socket.addEventListener('close', () => {
      console.log('WebSocket connection closed. Attempting to reconnect...')
      // this.reconnect()
    })

    this.socket.addEventListener('error', (error) => {
      console.error('WebSocket error:', error)
      // this.reconnect()
    })

    this.socket.addEventListener('open', () => {
      console.log('WebSocket connection established.')
    })

    // Setup main message handler
    this.messageHandler = (event: MessageEvent) => {
      try {
        const message = JSON.parse(event.data)
        const handlers = this.eventHandlers.get(message.event)
        if (handlers) {
          handlers.forEach((callback) => callback(message.data))
        }
      } catch (error) {
        console.error('Error parsing WebSocket message:', error)
      }
    }

    this.socket.addEventListener('message', this.messageHandler)
  }

  private connect() {
    if (this.socketUrl) {
      this.socket = new WebSocket(this.socketUrl)
    }
  }

  private isConnected(): boolean {
    return this.socket !== null && this.socket.readyState === WebSocket.OPEN
  }

  private dispacthEvent(eventName: string, data: any) {
    const handlers = this.eventHandlers.get(eventName)
    if (handlers) {
      handlers.forEach((callback) => callback(data))
    }
  }

  private initMediaStream() {
    if (this.mediaStream) return

    navigator.mediaDevices
      .getUserMedia({
        audio: {
          sampleRate: 16000,
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          advanced: [{ autoGainControl: true }]
        },
        video: {
          width: { ideal: 1280 },
          height: { ideal: 720 }
        }
      })
      .then((stream) => {
        this.mediaStream = stream
      })
      .catch((err) => {
        if (err instanceof Error) {
          let errMesg = `Failed to access media devices: ${err.message}`
          if (err.name === 'NotAllowedError') {
            errMesg += ' Please allow access to camera and microphone.'
          } else if (err.name === 'NotFoundError') {
            errMesg += ' No suitable media devices found.'
          } else {
            errMesg += ' An unknown error occurred.'
          }

          this.dispacthEvent('mod:media:error', { error: errMesg })
        }
      })
  }

  getMediaStream(): MediaStream | null {
    return this.mediaStream
  }

  on(eventName: string, callback: (data: EventListenerData) => void): () => void {
    if (!this.eventHandlers.has(eventName)) {
      this.eventHandlers.set(eventName, new Set())
    }
    this.eventHandlers.get(eventName)!.add(callback)

    // Return cleanup function for this specific handler
    return () => this.off(eventName, callback)
  }

  off(eventName: string, callback: (data: EventListenerData) => void): void {
    const handlers = this.eventHandlers.get(eventName)
    if (handlers) {
      handlers.delete(callback)
      if (handlers.size === 0) {
        this.eventHandlers.delete(eventName)
      }
    }
  }

  // Remove all listeners for a specific event
  offAll(eventName?: string): void {
    if (eventName) {
      this.eventHandlers.delete(eventName)
    } else {
      this.eventHandlers.clear()
    }
  }

  sendEvent(eventName: string, data: any = {}) {
    if (this.isConnected()) {
      const message = JSON.stringify({ event: eventName, data })
      this.socket?.send(message)
    }
  }

  sendBytes(data: Uint8Array) {
    if (this.isConnected()) {
      const safeBuffer = new Uint8Array(data.length)
      safeBuffer.set(data)

      this.socket?.send(safeBuffer)
    }
  }

  async recordStart() {
    if (!this.mediaStream) {
      this.dispacthEvent('mod:record:error', { error: 'Media stream not initialized' })
      return
    }
    try {
      this.audioContext = new AudioContext({ sampleRate: 16000 })
      await this.audioContext.audioWorklet.addModule('/audio-processor.js')

      this.audioSource = this.audioContext.createMediaStreamSource(this.mediaStream)
      this.audioWorkletNode = new AudioWorkletNode(this.audioContext, 'pcm-processor')

      this.audioWorkletNode.port.onmessage = (event) => {
        if (event.data) {
          const pcmData = new Uint8Array(event.data)
          this.sendBytes(pcmData)
        }
      }

      this.audioWorkletNode.port.onmessageerror = (error) => {
        console.error('Worklet port error:', error)
        this.dispacthEvent('mod:record:error', { error: 'Audio processing error' })
      }

      this.audioSource.connect(this.audioWorkletNode)
      this.audioWorkletNode.connect(this.audioContext.destination)
    } catch (error) {
      this.dispacthEvent('mod:record:error', { error: 'Failed to start audio recording' })
    }
  }

  async recordStop() {
    if (this.audioWorkletNode) {
      this.audioWorkletNode.disconnect()
      this.audioWorkletNode = null
    }
    if (this.audioSource) {
      this.audioSource.disconnect()
      this.audioSource = null
    }
    if (this.audioContext) {
      await this.audioContext.close()
      this.audioContext = null
    }
  }

  async captureScene() {
    if (!this.mediaStream) {
      this.dispacthEvent('mod:media:error', { error: 'Media stream not initialized' })
      return null
    }

    const videoTrack = this.mediaStream.getVideoTracks()[0]
    if (!videoTrack) {
      this.dispacthEvent('mod:media:error', { error: 'No video track available' })
      return null
    }

    try {
      // Use ImageCapture API for better performance (if available)
      if ('ImageCapture' in window) {
        const imageCapture = new ImageCapture(videoTrack)
        const blob = await imageCapture.takePhoto()
        const base64Image = await this.blobToBase64(blob)

        return base64Image
      }

      // Fallback to canvas approach
      const canvas = document.createElement('canvas')
      const settings = videoTrack.getSettings()
      canvas.width = settings.width || 1280
      canvas.height = settings.height || 720
      const ctx = canvas.getContext('2d', { willReadFrequently: false })

      if (!ctx) {
        throw new Error('Failed to get canvas context')
      }

      // Create temporary video element
      const video = document.createElement('video')
      video.srcObject = this.mediaStream
      video.muted = true
      video.playsInline = true

      await new Promise<void>((resolve, reject) => {
        video.onloadedmetadata = () => {
          video
            .play()
            .then(() => resolve())
            .catch(reject)
        }
        video.onerror = reject
      })

      ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
      const base64Image = canvas.toDataURL('image/jpeg', 0.5).split(',')[1]

      return base64Image
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : 'Failed to capture scene'
      this.dispacthEvent('mod:media:error', { error: errMsg })
      return null
    }
  }

  private async blobToBase64(blob: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onloadend = () => {
        const base64 = (reader.result as string).split(',')[1]
        resolve(base64)
      }
      reader.onerror = reject
      reader.readAsDataURL(blob)
    })
  }

  reconnect() {
    this.cleanup()
    this.connect()
  }

  cleanup() {
    if (this.socket) {
      // Remove message handler
      if (this.messageHandler) {
        this.socket.removeEventListener('message', this.messageHandler)
        this.messageHandler = null
      }
      this.socket.close()
      this.socket = null
    }
    // Clear all event handlers
    this.eventHandlers.clear()
    // Stop media stream
    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach((track) => track.stop())
      this.mediaStream = null
    }

    // Clean up audio context and nodes
    if (this.audioWorkletNode) {
      this.audioWorkletNode.disconnect()
      this.audioWorkletNode = null
    }
    if (this.audioSource) {
      this.audioSource.disconnect()
      this.audioSource = null
    }
    if (this.audioContext) {
      this.audioContext.close()
      this.audioContext = null
    }
  }
}
