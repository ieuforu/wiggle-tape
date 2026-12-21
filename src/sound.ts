import { priorBeat, room } from './music.ts'
import { clamp, type Score } from './score.ts'
import { choirPart, expression, pitch, sing, pose, syllable } from './choir.ts'
import { instruments, rate, rhythm } from './instruments.ts'
export { rate }
export function expressionAt(s: Score, i: number, phase: number) {
  if (!s.synth) return pose(i, phase, s.bpm, s.groove)
  const step = phase * 32,
    events = rhythm[i]
  const { age } = priorBeat(events, step, s.groove, true)
  const beat = Math.exp(-age * 2)
  return { open: beat, pulse: beat, round: 0 }
}
function part(s: Score, i: number) {
  const part = s.synth
    ? instruments({ ...s, muted: s.muted.map((m, k) => m || k !== i) }, false)
    : choirPart(s, i)
  return s.room ? room(part, rate) : part
}
export function render(s: Score) {
  if (s.synth && !s.room) return instruments(s)
  const out = new Float32Array(Math.round((rate * 480) / s.bpm))
  for (let i = 0; i < 4; i++) {
    const lane = part(s, i)
    for (let j = 0; j < out.length; j++) out[j] += lane[j]
  }
  for (let j = 0; j < out.length; j++) out[j] = Math.tanh(out[j] * (s.synth ? 1.23 : 1.22))
  return out
}
function audio(pcm: Float32Array) {
  const b = new AudioBuffer({ length: pcm.length, sampleRate: rate, numberOfChannels: 1 })
  b.getChannelData(0).set(pcm)
  return b
}
export function buffer(s: Score) {
  return audio(render(s))
}
type Lane = { src: AudioBufferSourceNode; gain: GainNode }
function fade({ gain, src }: Lane, t: number) {
  gain.gain.cancelScheduledValues(t)
  gain.gain.setTargetAtTime(0, t, 0.004)
  src.stop(t + 0.025)
}
type Solo = Lane & {
  i: number
  at: number
  until: number
  base: number
  variant: number
  number: number
  y: number
  synth: boolean
}
export class Player {
  ctx?: AudioContext
  lanes: Lane[] = []
  solo?: Solo
  at = 0
  duration = 1
  paused = 0
  private wake() {
    const ctx = (this.ctx ??= new AudioContext({ latencyHint: 'interactive' }))
    if (ctx.state !== 'running') void ctx.resume()
    return ctx
  }
  get playing() {
    return !!this.lanes.length
  }
  get phase() {
    return this.playing ? ((this.ctx!.currentTime - this.at) / this.duration + 1) % 1 : this.paused
  }
  pause() {
    this.paused = this.phase
    for (const lane of this.lanes) fade(lane, this.ctx!.currentTime)
    this.lanes = []
  }
  play(s: Score) {
    const ctx = this.wake()
    // Prepare while the old mix is still running, then crossfade at its current phase.
    const bus = ctx.createWaveShaper()
    const k = s.synth ? 1.23 : 1.22
    bus.curve = Float32Array.from({ length: 4097 }, (_, i) => Math.tanh((i / 2048 - 1) * 2 * k))
    bus.connect(ctx.destination)
    const next = s.tracks.map((_, i) => {
      const src = ctx.createBufferSource(),
        gain = ctx.createGain()
      src.buffer = audio(part(s, i))
      src.loop = true
      src.connect(gain).connect(bus)
      return { src, gain }
    })
    this.pause()
    const now = ctx.currentTime
    this.duration = next[0].src.buffer!.duration
    this.at = now - this.paused * this.duration
    for (const { src, gain } of next) {
      gain.gain.setValueAtTime(0, now)
      gain.gain.linearRampToValueAtTime(0.5, now + 0.012)
      src.start(now, this.paused * this.duration)
    }
    this.lanes = next
    let pending = next.length
    for (const lane of next)
      lane.src.onended = () => {
        if (--pending === 0) bus.disconnect()
      }
  }
  private tuning: Pick<Score, 'scale' | 'synth'> = {}
  private timer = 0
  private trigger(i: number, y: number, number: number, synth: boolean) {
    const ctx = this.wake()
    const base = pitch(i, y, this.tuning),
      variant = syllable(i, number * 2)
    const length = [0.47, 0.34, 0.38, 0.16][i]
    let pcm = sing(i, base, length, variant)
    if (synth && i !== 3) {
      const f = base
      pcm = pcm.map(
        (_, j) =>
          0.27 *
          Math.sin((f * 2 * Math.PI * j) / rate) *
          Math.exp((-6 * j) / rate) *
          Math.min(1, j / 100, (pcm.length - j) / 400),
      )
    }
    const src = ctx.createBufferSource(),
      gain = ctx.createGain()
    src.buffer = audio(pcm)
    gain.gain.value = 1.07
    src.connect(gain).connect(ctx.destination)
    const at = ctx.currentTime
    src.start(at)
    this.solo = { src, gain, i, base, at, until: at + length, variant, number, y, synth }
    this.timer = window.setInterval(() => {
      const voice = this.solo
      if (!voice || ctx.currentTime < voice.until) return
      clearInterval(this.timer)
      fade(voice, ctx.currentTime)
      this.trigger(voice.i, voice.y, voice.number + 1, voice.synth)
    }, 15)
  }
  begin(i: number, y: number, s: Score) {
    this.tuning = s
    const synth = !!s.synth
    this.end()
    const ctx = this.wake()
    this.lanes.forEach(({ gain }, k) =>
      gain.gain.setTargetAtTime(k === i ? 0 : 0.215, ctx.currentTime, 0.008),
    )
    this.trigger(i, y, 0, synth)
  }
  bend(y: number) {
    const solo = this.solo
    if (!solo) return
    const t = this.ctx!.currentTime
    const ratio = clamp(pitch(solo.i, y, this.tuning) / solo.base, 0.48, 2.2)
    solo.y = y
    // Account for the pitch-dependent duration when steering a syllable.
    const newSpeed = solo.i === 3 ? 0.75 + ratio * 0.25 : ratio

    const u = clamp((t - solo.at) / (solo.until - solo.at))
    const duration = solo.src.buffer!.duration / newSpeed
    solo.at = t - duration * u
    solo.until = solo.at + duration
    solo.src.playbackRate.setTargetAtTime(newSpeed, t, 0.022)
  }
  get drawing() {
    const a = this.solo
    if (!a) return undefined
    const u = (this.ctx!.currentTime - a.at) / (a.until - a.at)
    return { i: a.i, y: a.y, ...expression(a.i, u, a.variant) }
  }
  end() {
    if (!this.solo) return
    window.clearInterval(this.timer)
    const now = this.ctx!.currentTime
    fade(this.solo, now)
    this.solo = undefined
    for (const { gain } of this.lanes) gain.gain.setTargetAtTime(0.5, now, 0.012)
  }
}
