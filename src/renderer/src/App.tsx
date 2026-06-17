import { useEffect, useRef, useState } from 'react'
import CharacterVideo from '@renderer/shared/components/character-video'
import { TressaLive, type EventListenerData } from '@renderer/shared/tressa-live'
import { characterState } from '@renderer/shared/constants/character-state'
import useVideoUtil from '@renderer/shared/hooks/use-video-util'
import { useWakeWord } from '@renderer/shared/hooks/use-wake-word'
import { delay, getDurationAudio } from '@renderer/shared/util'
import AudioQueue from '@renderer/shared/audio-queue'
import TypeWritter from './shared/components/type-writter'
import VisualiazerImage from '@renderer/assets/voice-visualizer.json'
import Lottie from 'lottie-react'
import useAudioLevel from './shared/hooks/use-audio-level'

type StateMode = 'idle' | 'listening' | 'processing' | 'talking'
const GREETING_TEXT = 'Katakan “Hai Tressa” untuk memulai percakapan.'

function App(): React.JSX.Element {
  const videoRef = useRef<HTMLVideoElement>(null) as React.RefObject<HTMLVideoElement>
  const tressaLive = useRef<TressaLive | null>(null)
  const audioQueueRef = useRef(new AudioQueue())
  const isAllowTriggeredRef = useRef(true)
  const isFirstResponseAfterWakeWordRef = useRef(false)

  const [currentMode, setCurrentMode] = useState<StateMode>('idle')
  const [isGreeting, setIsGreeting] = useState(false)
  const [typeSpeed, setTypeSpeed] = useState(60)
  const [transcribeText, setTranscribeText] = useState(GREETING_TEXT)
  const {
    loopTo,
    talking,
    talkingLoop,
    cleanup: cleanupVideo,
    startIdleRandomLoop,
    stopIdleRandomLoop
  } = useVideoUtil(videoRef, characterState)

  const audioLevel = useAudioLevel(tressaLive.current?.getMediaStream() ?? null)
  const scale = 1 + audioLevel * 0.8

  useWakeWord({
    onDetected() {
      if (currentMode === 'idle' && isAllowTriggeredRef.current) {
        isFirstResponseAfterWakeWordRef.current = true
        // setTranscribeText('Waiting for response...')
        setTranscribeText('Process')
        tressaLive.current?.sendEvent('client:trigger')
        setCurrentMode('processing')
      }
    }
  })

  const onAiProcessing = () => {
    setCurrentMode('processing')
    setTranscribeText('Process')
    tressaLive.current?.recordStop()
  }

  const onStreamStart = () => {
    setCurrentMode('talking')
    audioQueueRef.current.setCallbacks({
      async onCompleted() {
        await delay(300)
        await loopTo('idle', false)
        setCurrentMode('listening')
        // setTranscribeText('Listening...')
        setTranscribeText('')
        tressaLive.current?.recordStart()
        tressaLive.current?.sendEvent('client:record')
      }
    })
  }

  const onStreamChunk = async (data: EventListenerData) => {
    const text = data.text
    const audio = data.audio
    const durationAudio = await getDurationAudio(data.audio)
    const durationMs = durationAudio * 1000
    const speed = durationMs / data.text.length
    setTypeSpeed(speed)

    if (!text || !audio) return

    if (data.chunk_index === 0) {
      loopTo('talking', false)

      if (isFirstResponseAfterWakeWordRef.current) {
        setIsGreeting(true)
        isFirstResponseAfterWakeWordRef.current = false
      } else {
        setIsGreeting(false)
      }
    }

    audioQueueRef.current.enqueue({
      audioBase64: audio,
      text: text,
      onChanged(duration, newText) {
        talkingLoop('talking', false)
        setTranscribeText(newText)
      }
    })
  }

  const onRecordEnded = () => {
    setCurrentMode('idle')
    setTranscribeText(GREETING_TEXT)
    setIsGreeting(false)
    tressaLive.current?.recordStop()
    isAllowTriggeredRef.current = false
  }

  useEffect(() => {
    const Socket_Url = import.meta.env.VITE_SOCKET_URL
    const live = new TressaLive(Socket_Url)
    tressaLive.current = live

    live.on('on:ai:processing', onAiProcessing)
    live.on('on:stream:start', onStreamStart)
    live.on('on:stream:chunk', onStreamChunk)
    live.on('on:record:ended', onRecordEnded)

    return () => {
      live.cleanup()
      cleanupVideo()
    }
  }, [talking, loopTo, cleanupVideo])

  useEffect(() => {
    if (currentMode === 'idle') {
      startIdleRandomLoop()
    } else {
      stopIdleRandomLoop()
    }
  }, [currentMode])

  // Prevent rapid retriggering by resetting the flag every 2 seconds
  useEffect(() => {
    const intv = setInterval(() => {
      if (!isAllowTriggeredRef.current) {
        isAllowTriggeredRef.current = true
      }
    }, 2000)

    return () => {
      clearInterval(intv)
    }
  }, [])

  // capture environment scene every 3 seconds when not processing or talking
  useEffect(() => {
    const sceneIntv = setInterval(() => {
      if (!['processing', 'talking'].includes(currentMode)) {
        tressaLive.current
          ?.captureScene()
          .then((image) => {
            if (image) {
              tressaLive.current?.sendEvent('client:capture_scene', { image })
            }
          })
          .catch((err) => console.error('Failed to capture scene:', err))
      }
    }, 3000)

    return () => {
      clearInterval(sceneIntv)
    }
  }, [currentMode])

  const isTextExist = transcribeText === '' ? false : true
  const isTextProcess = transcribeText === 'Process' ? true : false

  return (
    <div className="video-container">
      <CharacterVideo ref={videoRef} />

      {isGreeting && <TypeWritter text={'Tressa'} isBold textSize={30} top={'68%'} />}
      {isTextExist && !isTextProcess && <TypeWritter text={transcribeText} speed={typeSpeed} />}

      {!isTextExist && (
        <div
          className="lottie-container"
          style={{
            opacity: currentMode === 'processing' ? 0.5 : 1,
            transform: `scale(${scale})`,
            transition: 'transform 0.05s linear'
          }}
        >
          <Lottie animationData={VisualiazerImage} loop={true} />
        </div>
      )}
    </div>
  )
}

export default App
