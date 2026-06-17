import { useEffect, useRef, useState } from 'react'

export default function useAudioLevel(stream: MediaStream | null) {
  const [level, setLevel] = useState(0)
  const analyserRef = useRef<AnalyserNode | null>(null)
  const dataArrayRef = useRef<Uint8Array | null>(null)
  const rafRef = useRef<number>(null)

  useEffect(() => {
    if (!stream) return

    const audioContext = new AudioContext()
    const source = audioContext.createMediaStreamSource(stream)

    const analyser = audioContext.createAnalyser()
    analyser.fftSize = 256

    const bufferLength = analyser.frequencyBinCount
    const dataArray = new Uint8Array(bufferLength)

    source.connect(analyser)

    analyserRef.current = analyser
    dataArrayRef.current = dataArray

    const update = () => {
      analyser.getByteFrequencyData(dataArray)

      let sum = 0
      for (let i = 0; i < bufferLength; i++) {
        sum += dataArray[i]
      }

      const avg = sum / bufferLength

      // normalize 0 → 1
      setLevel(avg / 255)

      rafRef.current = requestAnimationFrame(update)
    }

    update()

    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current)
      audioContext.close()
    }
  }, [stream])

  return level
}
