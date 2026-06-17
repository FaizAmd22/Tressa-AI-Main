import { useEffect, useRef } from 'react'

type UseWakeWordProps = {
  onDetected?: () => void
}

export function useWakeWord({ onDetected }: UseWakeWordProps) {
  const onDetectedRef = useRef(onDetected)

  useEffect(() => {
    onDetectedRef.current = onDetected
  }, [onDetected])

  useEffect(() => {
    window.api.wakeWord
      .start()
      .then(() => console.log('[WakeWord] Detection started'))
      .catch((err) => console.error('[WakeWord] Failed to start:', err))

    const removeListener = window.api.wakeWord.onDetected(() => {
      console.log('[WakeWord] Detected!')
      onDetectedRef.current?.()
    })

    return () => {
      removeListener()
      window.api.wakeWord.stop().catch(console.error)
    }
  }, [])
}
