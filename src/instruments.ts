import { offset, melodic } from './music.ts'
import { sample, travel, type Score } from './score.ts'
export const rate = 48000
const tau = 2 * Math.PI
export const rhythm = [
  [0, 3, 6, 10, 12, 16, 19, 22, 26, 28, 30],
  [0, 6, 8, 14, 16, 22, 24, 27, 30],
  [2, 4, 7, 9, 12, 15, 18, 20, 23, 25, 28, 31],
  [0, 2, 4, 6, 8, 10, 12, 14, 15, 16, 18, 20, 22, 24, 26, 28, 30, 31],
]
export function instruments(s: Score, master = true) {
  const len = Math.round((rate * 480) / s.bpm)
  const data = new Float32Array(len)
  let seed = 2026
  const noise = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 2147483648 - 1
  }
  s.tracks.forEach((tr, i) => {
    if (!tr.length || s.muted[i]) return
    for (const beat of rhythm[i]) {
      const onset = beat + offset(beat, s.groove, beat % 2 ? 0.105 : 0)
      const [x, y] = sample(tr, travel(onset / 32))
      const f = melodic(i, y, s),
        f2 = melodic(i, y, s, true)
      const start = Math.round((len * onset) / 32)
      let prev = 0
      const n = Math.round(rate * [0.68, 0.32, 0.36, 0.19][i])
      for (let j = 0; j < n; j++) {
        let t = j / rate,
          a = t * f * tau,
          v = 0
        if (i === 0)
          v =
            0.17 *
            Math.exp(-6 * t) *
            (Math.sin(a + 0.93 * Math.sin(2 * a) * Math.exp(-19 * t)) + 0.22 * Math.sin(a * 2.006))
        if (i === 1)
          v = 0.285 * Math.exp(-5.3 * t) * (Math.sin(a) + 0.27 * Math.sin(2 * a) + 0.1 * Math.sin(3 * a))
        if (i === 2)
          v = 0.106 * Math.exp(-12 * t) * (Math.sin(a) + 0.33 * Math.sin(2.01 * a) + 0.15 * Math.sin(3 * a))
        if (i === 3) {
          const r = noise(),
            h = r - prev
          prev = r
          if (beat % 8 === 0 || beat === 14 || beat === 26)
            v =
              0.46 *
              Math.exp(-16 * t) *
              Math.sin(tau * ((45 + 20 * (1 - y)) * t + 2.1 * (1 - Math.exp(-60 * t))))
          else if (beat % 8 === 4)
            v = (0.145 * r + 0.1 * Math.sin(tau * (160 + 60 * x) * t)) * Math.exp(-19 * t)
          else v = 0.078 * h * Math.exp(-(45 + 60 * y) * t)
        }
        if (s.harmony && (i === 0 || i === 2))
          v = 0.88 * v + 0.058 * Math.sin(t * f2 * tau) * Math.exp(-(i === 0 ? 6 : 12) * t)
        data[(start + j) % len] += v * Math.min(1, j / (i === 3 ? 12 : 145), (n - j) / 560)
      }
    }
  })
  if (master) for (let k = 0; k < len; k++) data[k] = Math.tanh(data[k] * 1.23)
  return data
}
