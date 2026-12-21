import type { Film } from './replay.ts'
import {
  AudioBufferSource,
  CanvasSource,
  Output,
  BufferTarget,
  Mp4OutputFormat,
  WebMOutputFormat,
  canEncodeAudio,
  canEncodeVideo,
} from 'mediabunny'
import { sounds } from './choir.ts'
import { art } from './art.ts'
import { buffer, rate, render } from './sound.ts'
import { type Score, keys, ink, paper, colors } from './score.ts'
export function save(data: Blob, name: string) {
  const a = document.createElement('a')
  a.download = name.replace(/[^a-z0-9 _.\u0080-\uffff-]/gi, '-')
  a.href = URL.createObjectURL(data)
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 60000)
}
export function wav(s: Score) {
  const samples = render(s),
    len = samples.length * 2,
    bytes = new ArrayBuffer(44 + len),
    v = new DataView(bytes)
  const str = (i: number, x: string) => [...x].forEach((c, j) => v.setUint8(i + j, c.charCodeAt(0)))
  const u32 = (i: number, x: number) => v.setUint32(i, x, true)
  const u16 = (i: number, x: number) => v.setUint16(i, x, true)
  str(0, 'RIFF')
  u32(4, 36 + len)
  str(8, 'WAVEfmt ')
  u32(16, 16)
  u16(20, 1)
  u16(22, 1)
  u32(24, rate)
  u32(28, rate * 2)
  u16(32, 2)
  u16(34, 16)
  str(36, 'data')
  u32(40, len)
  samples.forEach((n, i) => v.setInt16(44 + i * 2, Math.round(n * 32767), true))
  save(new Blob([bytes], { type: 'audio/wav' }), s.title + '.wav')
}
export async function movie(
  s: Score,
  onFrame: (progress: number) => void,
  signal: AbortSignal,
  duet?: { score: Score; voice: number },
  film?: Film,
) {
  const width = 1440,
    height = 810,
    fps = 30
  const audioConfig = { numberOfChannels: 1, sampleRate: rate }
  const mp4 = (await canEncodeVideo('avc', { width, height })) && (await canEncodeAudio('aac', audioConfig))
  const target = new BufferTarget()
  const output = new Output({ target, format: mp4 ? new Mp4OutputFormat() : new WebMOutputFormat() })
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')!
  const video = new CanvasSource(canvas, {
    codec: mp4 ? 'avc' : 'vp9',
    bitrate: 4_000_000,
    keyFrameInterval: 2,
  })
  const audio = new AudioBufferSource({ codec: mp4 ? 'aac' : 'opus', bitrate: 128000 })
  output.addVideoTrack(video, { frameRate: fps })
  output.addAudioTrack(audio)
  await output.start()
  try {
    const b = buffer(s),
      a = duet ? buffer(duet.score) : b,
      total = Math.round((film?.duration ?? a.duration + b.duration) * fps)
    if (film) {
      const track = new AudioBuffer({ length: film.pcm.length, numberOfChannels: 1, sampleRate: rate })
      track.getChannelData(0).set(film.pcm)
      await audio.add(track)
    } else {
      await audio.add(a)
      await audio.add(b)
    }
    audio.close()
    if (duet || film) await document.fonts.load('600 36px Fredoka')
    for (let i = 0; i < total; i++) {
      signal.throwIfAborted()
      if (film) film.draw(ctx, i / fps)
      else if (duet) {
        const first = i / fps < a.duration
        const phase = first ? i / fps / a.duration : (i / fps - a.duration) / b.duration
        const song = first ? duet.score : s
        ctx.fillStyle = paper
        ctx.fillRect(0, 0, width, height)
        ctx.save()
        ctx.translate(0, 92)
        art(ctx, width, height - 156, song, phase, true)
        ctx.restore()
        ctx.textAlign = 'left'
        ctx.fillStyle = ink
        ctx.font = '680 46px Fredoka'
        ctx.fillText('Wiggle Tape', 48, 64)
        ctx.textAlign = 'right'
        ctx.font = '580 34px Fredoka'
        const label = first ? '01   Original' : '02   Remix'
        ctx.fillStyle = first ? '#ffda6b' : colors[duet.voice]
        ctx.beginPath()
        ctx.roundRect(width - 290, 18, 242, 62, 31)
        ctx.fill()
        ctx.strokeStyle = ink
        ctx.lineWidth = 3
        ctx.stroke()
        ctx.textAlign = 'center'
        ctx.fillStyle = ink
        ctx.fillText(label, width - 169, 61)
        ctx.font = '530 31px Fredoka'
        ctx.fillText(
          first
            ? 'Four voices. One line to change.'
            : 'I redrew ' + (s.synth ? keys : sounds)[duet.voice] + '. Which part would you change?',
          width / 2,
          height - 21,
        )
        ctx.fillStyle = ink
        ctx.fillRect(0, 89, width, 3)
        ctx.fillStyle = colors[duet.voice]
        ctx.fillRect(0, 83, width * phase, 7)
      } else art(ctx, width, height, s, (i / fps / b.duration) % 1, true, true)
      await video.add(i / fps, 1 / fps)
      if (i % 5 === 0) {
        onFrame(i / total)
        await new Promise((r) => setTimeout(r, 0))
      }
    }
    video.close()
    await output.finalize()
    signal.throwIfAborted()
    const ext = mp4 ? 'mp4' : 'webm'
    save(new Blob([target.buffer!], { type: 'video/' + ext }), s.title + (film ? '-replay' : '') + '.' + ext)
    return ext
  } catch (err) {
    if (output.state === 'started') await output.cancel()
    throw err
  }
}
