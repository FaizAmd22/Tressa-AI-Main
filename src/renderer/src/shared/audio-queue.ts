interface QueueItem {
  audioBase64: string
  text: string
  duration?: number
}

interface AudioQueueCallbacks {
  onChanged?: (duration: number, text: string) => void
  onCompleted?: () => void
}

class AudioQueue {
  private queue: QueueItem[] = []
  private isPlaying = false
  private currentAudio: HTMLAudioElement | null = null
  private callbacks: AudioQueueCallbacks = {}

  setCallbacks(callbacks: AudioQueueCallbacks) {
    this.callbacks = { ...this.callbacks, ...callbacks }
  }

  enqueue(params: {
    audioBase64: string
    text: string
    onChanged?: (duration: number, text: string) => void
  }) {
    console.log('[AudioQueue.enqueue] Adding to queue', {
      queueLength: this.queue.length,
      isPlaying: this.isPlaying,
      textLength: params.text.length,
      audioLength: params.audioBase64.length
    })

    this.queue.push({
      audioBase64: params.audioBase64,
      text: params.text
    })

    // Store onChanged callback if provided
    if (params.onChanged) {
      this.callbacks.onChanged = params.onChanged
    }

    this.playNext()
  }

  private async playNext() {
    console.log('[AudioQueue.playNext] Called', {
      isPlaying: this.isPlaying,
      queueLength: this.queue.length
    })

    if (this.isPlaying || this.queue.length === 0) {
      // Queue is empty and nothing is playing - trigger completion
      if (!this.isPlaying && this.queue.length === 0 && this.callbacks.onCompleted) {
        console.log('[AudioQueue.playNext] Queue complete, calling onCompleted')
        this.callbacks.onCompleted()
        this.callbacks = {} // Reset callbacks after completion
      }
      return
    }

    this.isPlaying = true
    const { audioBase64, text } = this.queue.shift()!

    console.log('[AudioQueue.playNext] Playing audio', {
      text,
      remainingInQueue: this.queue.length
    })

    // Notify text change

    const audio = new Audio(`data:audio/mp3;base64,${audioBase64}`)
    this.currentAudio = audio

    this.currentAudio.onloadedmetadata = () => {
      const duration = this.currentAudio?.duration || 0
      if (this.callbacks.onChanged) {
        this.callbacks.onChanged(duration, text)
      }
    }
    // audio.onloadedmetadata = () => {
    //   if (!isNaN(audio.duration)) {
    //     console.log('Duration:', audio.duration)
    //   }
    // }

    const handlePlaybackEnd = () => {
      console.log('[AudioQueue.playNext] Playback ended, continuing queue')
      this.cleanup()
      this.playNext()
    }

    this.currentAudio.onended = handlePlaybackEnd

    this.currentAudio.onerror = (error) => {
      console.error('[AudioQueue.playNext] Audio playback error:', error)
      handlePlaybackEnd()
    }

    try {
      await this.currentAudio.play()
      console.log('[AudioQueue.playNext] Audio playing started')
    } catch (error) {
      console.error('[AudioQueue.playNext] Audio play() error:', error)
      handlePlaybackEnd()
    }
  }

  private cleanup() {
    if (this.currentAudio) {
      this.currentAudio.onended = null
      this.currentAudio.onerror = null
      this.currentAudio = null
    }
    this.isPlaying = false
  }

  clear() {
    this.queue = []
    this.cleanup()
    if (this.currentAudio) {
      this.currentAudio.pause()
      this.currentAudio = null
    }
  }

  stop() {
    this.clear()
    this.callbacks = {}
  }
}

export default AudioQueue
