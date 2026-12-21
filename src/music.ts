import { type Score, clamp } from './score.ts'
export const scales = ['Classic', 'Sunshine', 'Moonlight']
export const grooves = ['Straight', 'Swing', 'Bounce']
export function offset(step: number, groove = 0, classic = 0) {
  return groove === 1
    ? step % 4 >= 2
      ? 0.47
      : 0
    : groove === 2
      ? step % 2
        ? 0.35
        : step % 4 === 2
          ? -0.14
          : 0
      : classic
}
export function priorBeat(steps: number[], beat: number, groove = 0, synth = false) {
  const at = (n: number) => n + offset(n, groove, synth && n % 2 ? 0.105 : 0)
  const step = steps.filter((b) => at(b) <= beat).at(-1) ?? steps.at(-1)!
  return { step, age: (beat - at(step) + 32) % 32 }
}
export function melodic(i: number, y: number, s: Pick<Score, 'scale' | 'synth'> = {}, harmony = false) {
  const synth = s.synth
  const original = synth
    ? i === 1
      ? [0, 5, 7, 12]
      : [0, 2, 4, 7, 9, 12, 14, 16, 19, 21]
    : i === 1
      ? [0, 3, 5, 8, 10, 12]
      : [0, 2, 4, 7, 9, 12, 14, 16, 19]
  const scale =
    s.scale === 1
      ? [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24]
      : s.scale === 2
        ? [0, 3, 5, 7, 10, 12, 15, 17, 19, 22, 24]
        : original
  const base = s.scale ? [60, 36, 60, 67][i] : (synth ? [60, 36, 72, 48] : [55, 40, 60, 67])[i]
  const last = s.scale ? (i === 1 ? 5 : 8) : scale.length - 1
  const index = Math.round(clamp(1 - y) * last)
  const key = harmony ? (index >= 2 ? scale[index - 2] : scale[index + 2] - 12) : scale[index]
  return 440 * 2 ** ((base + key - 69) / 12)
}
// Circular early reflections preserve the tail across the eight-beat boundary.
export function room(pcm: Float32Array, rate: number) {
  const out = pcm.slice()
  for (const [delay, gain] of [
    [0.037, 0.117],
    [0.059, 0.093],
    [0.083, 0.072],
    [0.126, 0.052],
    [0.165, 0.037],
    [0.245, 0.026],
  ]) {
    const n = Math.round(rate * delay)
    for (let k = 0; k < pcm.length; k++) out[(k + n) % pcm.length] += gain * pcm[k]
  }
  return out
}
