import { offset, priorBeat, melodic } from './music.ts'
import { clamp, sample, travel, type Score } from './score.ts'
import { rate } from './instruments.ts'

const tau = Math.PI * 2
// Phrases leave space for the rabbit to answer the cat.
const phrases = [
  [0, 3, 6, 10, 16, 19, 22, 25],
  [0, 6, 8, 14, 16, 22, 24, 30],
  [5, 8, 12, 14, 21, 24, 27, 29, 31],
  [0, 2, 4, 6, 8, 10, 12, 14, 15, 16, 18, 20, 22, 24, 26, 28, 30, 31],
]
export const sounds = ['Meow', 'Ribbit', 'La la', 'Chirp']
export const pitch = melodic
export function syllable(i: number, step: number) {
  if (i === 3) return step % 8 === 0 || step === 14 || step === 26 ? 0 : step % 8 === 4 ? 1 : 2
  return step % 3
}
export function phrase(i: number, step: number, bpm: number, groove = 0) {
  const beats = phrases[i],
    next = beats[beats.indexOf(step) + 1] ?? 32 + beats[0]
  const seconds = ((next + offset(next, groove) - step - offset(step, groove)) * 15) / bpm
  const variant = syllable(i, step)
  const length = Math.min(i === 3 ? [0.185, 0.16, 0.111][variant] : [0.55, 0.355, 0.33][i], seconds * 0.94)
  return { length, variant }
}
const ease = (x: number) => clamp(x) ** 2 * (3 - 2 * clamp(x))
export function expression(i: number, u: number, v: number) {
  if (u < 0 || u >= 1) return { open: 0, round: 0, pulse: 0 }
  const start = [0.24, 0.22, 0.18, 0.09][i],
    end = [0.48, 0.44, 0.6, 0.28][i]
  const open = (0.12 + 0.88 * ease(u / start)) * (1 - ease((u - end) / (1 - end)))
  const round =
    i === 0
      ? ease((u - 0.28) * 2.4)
      : i === 1
        ? 1 - ease(u * 3)
        : i === 2
          ? v === 1
            ? 0.84
            : 0.15
          : v === 0
            ? 1
            : 0.15
  return { open, round, pulse: Math.sin(Math.PI * Math.sqrt(u)) * (1 - u) ** 0.6 }
}
export function pose(i: number, phase: number, bpm: number, groove = 0) {
  const beat = phase * 32,
    steps = phrases[i]
  const { step, age } = priorBeat(steps, beat, groove)
  const { length, variant } = phrase(i, step, bpm, groove)
  return expression(i, (age * 15) / bpm / length, variant)
}

// A periodic glottal pulse excites three moving vowel resonances.
// The formants stay independent of the sung pitch, even high in the scale.
const vowels = [
  // M -> ee -> ah -> ow
  [
    [320, 1030, 2300],
    [490, 2710, 3390],
    [1120, 1730, 3070],
    [590, 1080, 2790],
    [360, 880, 2470],
  ],
  // closed throat -> gwa -> hollow pocket
  [
    [240, 670, 1400],
    [360, 770, 2100],
    [730, 1180, 2030],
    [540, 940, 1700],
    [260, 580, 1390],
  ],
  // l -> ah
  [
    [320, 1010, 2660],
    [450, 1350, 2800],
    [930, 1480, 2900],
    [910, 1420, 2800],
    [810, 1300, 2800],
  ],
  // lu
  [
    [280, 830, 2650],
    [410, 1120, 2760],
    [520, 970, 2430],
    [530, 960, 2640],
    [390, 910, 2410],
  ],
]
const table = Float32Array.from({ length: 8192 }, (_, j) => Math.sin((j * tau) / 8192))
function sin(cycles: number) {
  return table[Math.floor(8192 * cycles) & 8191]
}
const cache = new Map<string, Float32Array>()
export function sing(i: number, f: number, length: number, v: number) {
  const n = Math.round(length * rate),
    id = [i, f, n, v].join('/')
  const found = cache.get(id)
  if (found) return found
  const wave = new Float32Array(n)
  let seed = 8703,
    prev = 0,
    phase = 0,
    energy = 0
  const noise = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 2147483648 - 1
  }
  const frames = vowels[i === 2 && v === 1 ? 3 : i]
  const count = Math.min(40, Math.floor(6900 / f))
  const amp = new Float32Array(count + 1),
    delta = new Float32Array(count + 1)
  const hop = 96
  for (let j = 0; j < n; j++) {
    const t = j / rate,
      u = j / n
    let a = 0
    if (i === 3) {
      // Beatbox plosive / breath / pitched chirp
      const r = noise(),
        air = r - prev
      prev = r
      if (v === 0) {
        phase += (53 + f * 0.027 + 220 * Math.exp(-t * 49)) / rate
        a = 0.69 * Math.exp(-t * 19) * (sin(phase) + 0.26 * sin(phase * 2)) + 0.14 * r * Math.exp(-t * 160)
      } else if (v === 1) {
        phase += (150 + f * 0.18 + 340 * Math.exp(-t * 44)) / rate
        a = (0.28 * sin(phase) + 0.33 * r + 0.15 * air) * Math.exp(-23 * t)
      } else {
        phase += (f * 1.45 * (1 + 0.34 * sin(u * 0.7))) / rate
        a = 0.18 * (sin(phase) + 0.16 * sin(2 * phase)) * Math.exp(-u * 3) + 0.14 * air * Math.exp(-50 * t)
      }
      a *= Math.min(1, j / 36, (n - j) / 240)
    } else {
      // Update the spectral envelope every 2 ms and interpolate between frames.
      if (j % hop === 0) {
        const U = clamp((j + hop) / n)
        const pos =
          U < 0.105
            ? U / 0.105
            : U < 0.29
              ? 1 + (U - 0.105) / 0.185
              : U < 0.74
                ? 2 + (U - 0.29) / 0.45
                : 3 + (U - 0.74) / 0.26
        const k = Math.min(3, Math.floor(pos)),
          m = ease(pos - k)
        const [f1, f2, f3] = frames[k].map((x, h) => x + (frames[k + 1][h] - x) * m)
        let total = 0
        for (let h = 1; h <= count; h++) {
          const hz = h * f
          const peak = (center: number, width: number) => 1 / (1 + ((hz - center) / width) ** 2)
          const res = peak(f1, i === 1 ? 90 : 165) + 0.57 * peak(f2, 190) + 0.25 * peak(f3, 230)
          const base = h === 1 ? (i === 1 ? 0.45 : i === 2 ? 0.91 : 0.48) : 0.06 / h
          const weight = base + res / (1 + hz / 2700)
          delta[h] = weight
          total += weight * weight
        }
        const scale = 1 / Math.sqrt(total)
        for (let h = 1; h <= count; h++) delta[h] = (delta[h] * scale - amp[h]) / hop
      }
      const wobble = 0.009 * sin(5.6 * t) * ease(u * 3)
      const bend =
        i === 0
          ? -0.24 * Math.exp(-u * 14) +
            0.065 * Math.exp(-((u - 0.23) ** 2) / 0.016) -
            0.19 * ease((u - 0.62) / 0.38)
          : i === 1
            ? 0.26 * Math.exp(-u * 10) - 0.1 * u + 0.018 * sin(t * 33)
            : -0.08 * Math.exp(-u * 17) + 0.025 * sin(1.7 * u) - 0.009 * u
      phase += (f * (1 + bend + wobble)) / rate
      for (let h = 1; h <= count; h++) {
        amp[h] += delta[h]
        a += amp[h] * sin(phase * h)
      }
      const flutter = i === 1 ? 0.6 + 0.4 * sin(t * 27) : 1 + 0.037 * sin(t * 6)
      const env = ease(u / 0.061) * (1 - ease((u - 0.52) / 0.48)) * (0.55 + 0.45 * ease(u / 0.21))
      a = (a * flutter + 0.018 * noise()) * env
    }
    energy += a * a
    wave[j] = a
  }
  const goal = i === 3 ? [0.152, 0.082, 0.05][v] : [0.105, 0.113, 0.094][i]
  const gain = goal / Math.sqrt(Math.max(1e-9, energy / n))
  for (let j = 0; j < n; j++) wave[j] = Math.tanh(wave[j] * gain)
  if (cache.size >= 160) cache.delete(cache.keys().next().value!)
  cache.set(id, wave)
  return wave
}

export function choirPart(s: Score, i: number) {
  const out = new Float32Array(Math.round((rate * 480) / s.bpm))
  const tr = s.tracks[i]
  if (!tr.length || s.muted[i]) return out
  for (const beat of phrases[i]) {
    const { length, variant } = phrase(i, beat, s.bpm, s.groove)
    const onset = beat + offset(beat, s.groove)
    const [, y] = sample(tr, travel(onset / 32))
    const wave = sing(i, pitch(i, y, s), length, variant)
    const harmony = s.harmony && (i === 0 || i === 2) ? sing(i, pitch(i, y, s, true), length, variant) : null
    const start = Math.round((out.length * onset) / 32)
    for (let j = 0; j < wave.length; j++)
      out[(start + j) % out.length] += harmony ? wave[j] * 0.85 + harmony[j] * 0.36 : wave[j]
  }
  return out
}
