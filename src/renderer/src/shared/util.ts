import { CharacterState, CharacterStyle } from '@renderer/shared/types'

export function getStateFromTime(time: number, states: CharacterState): CharacterStyle | null {
  for (const key in states) {
    const character = key as CharacterStyle
    const stateTime = states[character].time
    if (stateTime && time >= stateTime.start && time < stateTime.end) {
      return character
    }
  }

  return null
}

export async function playBase64Audio(base64Audio: string): Promise<void> {
  const audio = new Audio(`data:audio/wav;base64,${base64Audio}`)
  return new Promise((resolve, reject) => {
    audio.onended = () => resolve()
    audio.onerror = (err) => reject(err)
    audio.play().catch((err) => reject(err))
  })
}

export function delayFn(ms: number, fn: () => void): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(() => {
      fn()
      resolve()
    }, ms)
  })
}

export function delay(ms: number) {
  return new Promise((resolve) => {
    setTimeout(() => {
      resolve(null)
    }, ms)
  })
}

// export async function getDurationAudio(bytes: Uint8Array) {
//   const ctx = new AudioContext()
//   const buffer = await ctx.decodeAudioData(bytes.buffer)
//   return buffer.duration
// }

export async function getDurationAudio(base64: string): Promise<number> {
  const binaryString = atob(base64.replace(/^data:audio\/mpeg;base64,/, ''))
  const len = binaryString.length
  const bytes = new Uint8Array(len)

  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i)
  }

  const audioCtx = new AudioContext()
  const audioBuffer = await audioCtx.decodeAudioData(bytes.buffer)

  return audioBuffer.duration
}
