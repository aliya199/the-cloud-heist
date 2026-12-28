import { Howl } from 'howler'

type Effect = 'join' | 'wrong' | 'solve' | 'stage'

const effectNotes: Record<Effect, Array<{ frequency: number; duration: number }>> = {
  join: [
    { frequency: 440, duration: 0.09 },
    { frequency: 660, duration: 0.12 },
  ],
  wrong: [
    { frequency: 220, duration: 0.12 },
    { frequency: 165, duration: 0.16 },
  ],
  solve: [
    { frequency: 523, duration: 0.1 },
    { frequency: 659, duration: 0.1 },
    { frequency: 784, duration: 0.1 },
    { frequency: 1047, duration: 0.22 },
  ],
  stage: [{ frequency: 587, duration: 0.14 }],
}

const sounds = new Map<Effect, Howl>()
let effectsEnabled = false

function makeWaveData(notes: Array<{ frequency: number; duration: number }>) {
  const sampleRate = 22050
  const samples = notes.reduce(
    (total, note) => total + Math.floor(sampleRate * note.duration),
    0,
  )
  const bytes = new ArrayBuffer(44 + samples * 2)
  const view = new DataView(bytes)
  const writeText = (offset: number, value: string) => {
    for (let index = 0; index < value.length; index += 1) {
      view.setUint8(offset + index, value.charCodeAt(index))
    }
  }

  writeText(0, 'RIFF')
  view.setUint32(4, 36 + samples * 2, true)
  writeText(8, 'WAVE')
  writeText(12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 1, true)
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, sampleRate * 2, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  writeText(36, 'data')
  view.setUint32(40, samples * 2, true)

  let sampleIndex = 0
  for (const note of notes) {
    const length = Math.floor(sampleRate * note.duration)
    for (let index = 0; index < length; index += 1) {
      const fade = Math.min(1, index / 180, (length - index) / 500)
      const wave = Math.sin((2 * Math.PI * note.frequency * index) / sampleRate)
      view.setInt16(44 + sampleIndex * 2, wave * fade * 4800, true)
      sampleIndex += 1
    }
  }

  let binary = ''
  const data = new Uint8Array(bytes)
  for (let offset = 0; offset < data.length; offset += 0x8000) {
    binary += String.fromCharCode(...data.subarray(offset, offset + 0x8000))
  }
  return `data:audio/wav;base64,${btoa(binary)}`
}

export function setSoundEffectsEnabled(enabled: boolean) {
  effectsEnabled = enabled
}

export function playSoundEffect(effect: Effect) {
  if (!effectsEnabled) return

  let sound = sounds.get(effect)
  if (!sound) {
    sound = new Howl({
      src: [makeWaveData(effectNotes[effect])],
      volume: 0.28,
    })
    sounds.set(effect, sound)
  }
  sound.play()
}
