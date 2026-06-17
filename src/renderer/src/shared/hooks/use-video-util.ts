import { CharacterState } from '@renderer/shared/types'
import { useCallback, useEffect, useRef } from 'react'
import { idleCharacterState } from '../constants/character-state'

function useVideoUtil(
  videoRef: React.RefObject<HTMLVideoElement>,
  states: CharacterState,
  initialState: keyof CharacterState = 'idle'
) {
  const cleanupRef = useRef<(() => void) | null>(null)
  const idleRandomIntervalRef = useRef<NodeJS.Timeout | null>(null)
  const currentStateRef = useRef<keyof CharacterState | null>(null)

  const startIdleRandomLoop = () => {
    const video = videoRef.current
    if (!video) return

    stopIdleRandomLoop()

    const idleKeys = Object.keys(idleCharacterState)
    let lastState: string | null = null

    const playRandom = async () => {
      const video = videoRef.current
      if (!video) return

      let randomKey: string
      do {
        randomKey = idleKeys[Math.floor(Math.random() * idleKeys.length)]
      } while (randomKey === lastState && idleKeys.length > 1)

      lastState = randomKey
      const stateTime = idleCharacterState[randomKey].time
      console.log('[IdleRandom] Playing:', randomKey)
      video.currentTime = stateTime.start

      if (video.paused) {
        await video.play().catch(() => {})
      }

      const onTimeUpdate = () => {
        if (video.currentTime >= stateTime.end) {
          video.removeEventListener('timeupdate', onTimeUpdate)

          playRandom()
        }
      }

      video.addEventListener('timeupdate', onTimeUpdate)
      cleanupRef.current = () => {
        video.removeEventListener('timeupdate', onTimeUpdate)
      }
    }

    playRandom()
  }

  const stopIdleRandomLoop = () => {
    if (idleRandomIntervalRef.current) {
      clearInterval(idleRandomIntervalRef.current)
      idleRandomIntervalRef.current = null
    }

    cleanupRef.current?.()
  }

  useEffect(() => {
    const video = videoRef.current
    if (!video) return

    const stateTime = states[initialState].time
    video.currentTime = stateTime.start

    const onTimeUpdate = () => {
      if (video.currentTime >= stateTime.end || video.paused) {
        video.currentTime = stateTime.start
        video.play().catch(() => {})
      }
    }

    video.addEventListener('timeupdate', onTimeUpdate)
    cleanupRef.current = () => {
      video.removeEventListener('timeupdate', onTimeUpdate)
    }

    return () => {
      if (cleanupRef.current) {
        cleanupRef.current()
        cleanupRef.current = null
      }
    }
  }, [initialState, states])

  const seekTo = useCallback(
    async (state: keyof CharacterState): Promise<void> => {
      const video = videoRef.current
      if (!video) return

      const stateTime = states[state].time
      if (stateTime) {
        await performTransition(video, stateTime.start)
      }
    },
    [videoRef, states]
  )

  const loopTo = useCallback(
    async (state: keyof CharacterState, withTransition: boolean = true): Promise<void> => {
      const video = videoRef.current
      if (!video) return

      // Wait for video to be ready
      await waitForVideoReady(video)

      // Cleanup previous loop listener if exists
      if (cleanupRef.current) {
        cleanupRef.current()
        cleanupRef.current = null
      }

      // Reset playback rate
      video.playbackRate = 1

      const stateTime = states[state].time
      if (stateTime) {
        console.log(
          `LoopTo ${state}: start=${stateTime.start}s, end=${stateTime.end}s, videoDuration=${video.duration}s`
        )

        // Reset video if it's ended
        if (video.ended) {
          video.currentTime = 0
        }

        // Do transition without callback
        if (withTransition) {
          await performTransition(video, stateTime.start)
        } else {
          video.currentTime = stateTime.start
        }

        // Setup loop listener AFTER transition completes
        const onTimeUpdate = () => {
          if (video.currentTime >= stateTime.end || video.paused) {
            video.currentTime = stateTime.start
            video.play().catch(() => {})
          }
        }

        video.addEventListener('timeupdate', onTimeUpdate)

        // Store cleanup function
        cleanupRef.current = () => {
          video.removeEventListener('timeupdate', onTimeUpdate)
        }

        // Play video after transition
        await video.play().catch((err) => {
          console.error('Failed to play video:', err)
        })
      }
    },
    [videoRef, states]
  )

  const talkingLoop = useCallback(
    async (state: keyof CharacterState, withTransition: boolean = true): Promise<void> => {
      const video = videoRef.current
      if (!video) return

      // Wait for video to be ready
      await waitForVideoReady(video)

      const stateTime = states[state].time
      if (!stateTime) return

      const isSameState = currentStateRef.current === state

      const isWithinRange =
        video.currentTime >= stateTime.start && video.currentTime < stateTime.end

      console.log(
        `LoopTo ${state}, sameState=${isSameState}, withinRange=${isWithinRange}, currentTime=${video.currentTime}`
      )

      if (state === 'talking' && isSameState && isWithinRange) {
        return
      }

      // Cleanup previous loop listener if exists
      if (cleanupRef.current) {
        cleanupRef.current()
        cleanupRef.current = null
      }

      // Reset playback rate
      video.playbackRate = 1

      if (video.ended) {
        video.currentTime = stateTime.start
      }

      // Transition hanya jika perlu
      if (!isSameState || !isWithinRange) {
        if (withTransition) {
          await performTransition(video, stateTime.start)
        } else {
          video.currentTime = stateTime.start
        }
      }

      // Loop listener
      const onTimeUpdate = () => {
        if (video.currentTime >= stateTime.end) {
          video.currentTime = stateTime.start
          video.play().catch(() => {})
        }
      }

      video.addEventListener('timeupdate', onTimeUpdate)

      cleanupRef.current = () => {
        video.removeEventListener('timeupdate', onTimeUpdate)
      }

      currentStateRef.current = state

      await video.play().catch(() => {})
    },
    [videoRef, states]
  )

  const talking = useCallback(
    async (durationSec: number, audioBase64?: string, withTransition: boolean = true) => {
      const video = videoRef.current
      if (!video) return

      // Wait for video to be ready
      await waitForVideoReady(video)

      // Cleanup previous loop listener if exists
      if (cleanupRef.current) {
        cleanupRef.current()
        cleanupRef.current = null
      }

      console.log('durationSec :', durationSec)

      // const talkingStateName: keyof CharacterState = durationSec >= 8 ? 'talking' : 'talking2'
      const talkingStateName: keyof CharacterState = 'talking'

      const stateStartTime = states[talkingStateName].time.start
      const stateEndTime = states[talkingStateName].time.end

      const stateTimeDiff = stateEndTime - stateStartTime
      const loopCount = Math.ceil((durationSec * 1000) / (stateTimeDiff * 1000))
      const playbackRate = (stateTimeDiff * loopCount) / durationSec

      console.log(
        `Talking state: duration=${durationSec}s, stateTimeDiff=${stateTimeDiff}s, loopCount=${loopCount}, playbackRate=${playbackRate}, videoDuration=${video.duration}s`
      )

      // Reset video if it's ended
      if (video.ended) {
        video.currentTime = 0
      }

      // video.playbackRate = playbackRate

      // Do transition without callback
      if (withTransition) {
        await performTransition(video, stateStartTime)
      } else {
        video.currentTime = stateStartTime
      }

      // Setup loop listener AFTER transition completes
      let currentLoop = 0
      let lastTime = stateStartTime
      const onTimeUpdate = () => {
        const currentTime = video.currentTime
        console.log(
          `Time update: currentTime=${currentTime.toFixed(2)}s, lastTime=${lastTime.toFixed(2)}s, loopCount=${currentLoop}/${loopCount}`
        )

        // Check if we reached the end OR video jumped back (ended)
        if (
          currentTime >= stateEndTime - 0.1 ||
          (currentTime < lastTime && currentLoop < loopCount)
        ) {
          currentLoop++
          console.log(`Loop ${currentLoop}/${loopCount}`)
          if (currentLoop < loopCount) {
            video.currentTime = stateStartTime
            lastTime = stateStartTime
          } else {
            video.removeEventListener('timeupdate', onTimeUpdate)

            // fallback loop idle supaya video tidak freeze
            const idleState = states['idle'].time
            video.currentTime = idleState.start

            const idleLoop = () => {
              if (video.currentTime >= idleState.end) {
                video.currentTime = idleState.start
              }
            }

            video.addEventListener('timeupdate', idleLoop)

            cleanupRef.current = () => {
              video.removeEventListener('timeupdate', idleLoop)
            }
          }
        } else {
          lastTime = currentTime
        }
      }

      video.addEventListener('timeupdate', onTimeUpdate)

      // Store cleanup function
      cleanupRef.current = () => {
        video.removeEventListener('timeupdate', onTimeUpdate)
      }

      if (!audioBase64) {
        await video.play()
        return
      }

      // Play video after transition
      const audio = new Audio(`data:audio/wav;base64,${audioBase64}`)

      // Wait for audio to finish
      const audioEndPromise = new Promise<void>((resolve) => {
        audio.onended = () => resolve()
      })

      await Promise.all([
        audio.play().catch((err) => console.error('Failed to play audio:', err)),
        video.play().catch((err) => console.error('Failed to play video:', err))
      ])
      await audioEndPromise

      // Reset playback rate after talking
      // video.playbackRate = 1
      console.log('Talking completed, playback rate reset to 1')
    },
    [videoRef, states]
  )

  const cleanup = useCallback(() => {
    if (cleanupRef.current) {
      cleanupRef.current()
      cleanupRef.current = null
    }
  }, [])

  return {
    seekTo,
    loopTo,
    talkingLoop,
    talking,
    cleanup,
    startIdleRandomLoop,
    stopIdleRandomLoop
  }
}

// Helper functions moved outside to prevent re-creation
const waitForVideoReady = async (video: HTMLVideoElement): Promise<void> => {
  // Wait for video to have sufficient data
  if (video.readyState < 2) {
    await new Promise<void>((resolve) => {
      const onLoadedData = () => {
        video.removeEventListener('loadeddata', onLoadedData)
        resolve()
      }
      video.addEventListener('loadeddata', onLoadedData)
    })
  }
}

const performTransition = async (
  video: HTMLVideoElement,
  startTime: number
  // callback?: () => void
): Promise<void> => {
  // Fade out
  video.style.transition = 'opacity 0.3s ease'
  video.style.opacity = '0'

  await new Promise((r) => setTimeout(r, 300))

  video.currentTime = startTime

  video.style.opacity = '1'

  await video.play().catch(() => {})
}

export default useVideoUtil
