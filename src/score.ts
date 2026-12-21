export type Point = [number, number]
export type Score = {
  title: string
  bpm: number
  synth?: boolean
  groove?: number
  scale?: number
  harmony?: boolean
  room?: boolean
  tracks: Point[][]
  muted: boolean[]
}
export const keys = ['Keys', 'Bass', 'Pluck', 'Drums']
export const colors = ['#ff634e', '#51c9a1', '#ab92f5', '#ffc63e']
export const ink = '#211f1b',
  paper = '#fffdf5'
export const clamp = (n: number, a = 0, b = 1) => Math.min(b, Math.max(n, a))
export function sample(p: Point[], r: number): Point {
  const k = clamp(r) * (p.length - 1),
    i = Math.floor(k),
    a = p[i],
    b = p[i + 1] || a
  return [a[0] + (b[0] - a[0]) * (k - i), a[1] + (b[1] - a[1]) * (k - i)]
}
export function resample(p: Point[], n = 48): Point[] {
  if (!p.length) return []
  let lengths = [0]
  for (let i = 1; i < p.length; i++)
    lengths.push(lengths[i - 1] + Math.hypot(2 * (p[i][0] - p[i - 1][0]), p[i][1] - p[i - 1][1]))
  let i = 1
  return Array.from({ length: n }, (_, j) => {
    const pos = (lengths.at(-1)! * j) / (n - 1)
    while (i < p.length - 1 && lengths[i] < pos) i++
    const a = p[i - 1],
      b = p[i] || a,
      t = (pos - lengths[i - 1]) / (lengths[i] - lengths[i - 1] || 1)
    return [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]
  })
}
export function startScore(): Score {
  const curves = [
    [4, 34, 12, 37, 10, 8, 20, 15, 30, 22, 23, 49, 19, 35, 15, 20, 34, 9, 39, 22, 44, 36, 47, 25, 51, 19],
    [6, 77, 12, 52, 17, 81, 24, 78, 31, 75, 35, 47, 43, 56, 52, 66, 43, 93, 39, 78, 35, 60, 55, 67, 60, 80],
    [95, 47, 87, 53, 89, 9, 80, 15, 71, 21, 77, 49, 81, 34, 85, 19, 65, 14, 62, 34, 59, 51, 55, 49, 51, 47],
    [62, 62, 67, 48, 71, 52, 73, 69, 75, 87, 83, 91, 85, 73, 86, 63, 90, 58, 94, 71],
  ]
  return {
    title: 'Sunny Side A',
    synth: false,
    bpm: 108,
    muted: [false, false, false, false],
    tracks: curves.map((c) => {
      let pts: Point[] = []
      for (let i = 0; i < c.length - 2; i += 6)
        for (let j = 0; j <= 40; j++) {
          let t = j / 40,
            u = 1 - t
          function coord(k: number) {
            return (
              (u ** 3 * c[k] + 3 * u * u * t * c[k + 2] + 3 * u * t * t * c[k + 4] + t ** 3 * c[k + 6]) / 100
            )
          }
          pts.push([coord(i), coord(i + 1)])
        }
      return resample(pts)
    }),
  }
}
export function randomScore(): Score {
  const s = startScore()
  s.bpm = 84 + Math.floor(Math.random() * 21) * 3
  s.title = ['Peach Soda', 'Late Checkout', 'Jelly Jam', 'In Orbit', 'Moon Milk', 'Soft Serve'][
    Math.floor(Math.random() * 6)
  ]
  s.tracks = s.tracks.map((_, i) => {
    let pts: Point[] = [],
      cycles = 1.2 + Math.random() * 1.5,
      phase = Math.random() * 6
    for (let j = 0; j <= 120; j++) {
      let u = j / 120,
        t = u * Math.PI * 2 * cycles + phase
      let x = 0.1 + 0.3 * u + (i > 1 ? 0.5 : 0) + 0.042 * Math.cos(t)
      let y = 0.28 + 0.44 * (i % 2) + 0.16 * Math.sin(t) + 0.036 * Math.sin(2 * t)
      pts.push([x, y])
    }
    return resample(Math.random() > 0.5 ? pts : pts.reverse())
  })
  return s
}
export function pack(s: Score) {
  const title = Array.from(new TextEncoder().encode(s.title.slice(0, 32)))
  const fx = (s.scale || 0) | ((s.groove || 0) << 2) | (s.harmony ? 16 : 0) | (s.room ? 32 : 0)
  const bytes = [
    fx ? 3 : s.synth ? 2 : 1,
    s.bpm,
    s.muted.reduce((a, b, i) => a + (+b << i), 0),
    title.length,
    ...title,
    ...(fx ? [fx | (s.synth ? 64 : 0)] : []),
  ]
  for (const tr of s.tracks) {
    bytes.push(tr.length)
    for (const [x, y] of tr) bytes.push(Math.round(clamp(x) * 255), Math.round(clamp(y) * 255))
  }
  return btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '')
}
export function unpack(s: string): Score {
  const invalid = () => {
    throw Error('Invalid tape')
  }
  if (s.length > 820 || !/^[a-zA-Z0-9_-]+$/.test(s)) invalid()
  const bytes = Uint8Array.from(atob(s.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0))
  const [version, bpm, mask, len] = bytes
  if ((version !== 1 && version !== 2 && version !== 3) || bpm < 60 || bpm > 180 || mask > 15 || len > 128)
    invalid()
  let pos = 4 + len
  const title = new TextDecoder('utf-8', { fatal: true }).decode(bytes.slice(4, pos))
  if (title.length > 32) invalid()
  const fx = version === 3 ? bytes[pos++] : 0
  if (fx > 127 || (fx & 3) > 2 || ((fx >> 2) & 3) > 2) invalid()
  const tracks = keys.map(() => {
    const n = bytes[pos++]
    if (n !== 0 && n !== 48) invalid()
    const points: Point[] = []
    for (let i = 0; i < n; i++) points.push([bytes[pos++] / 255, bytes[pos++] / 255])
    return points
  })
  if (pos !== bytes.length) invalid()
  return {
    title,
    bpm,
    synth: version === 2 || !!(fx & 64),
    scale: fx & 3,
    groove: (fx >> 2) & 3,
    harmony: !!(fx & 16),
    room: !!(fx & 32),
    tracks,
    muted: keys.map((_, i) => !!(mask & (1 << i))),
  }
}
export const travel = (phase: number) => Math.abs((phase % 1) * 2 - 1)

// Invitations are self-contained. Keep only one prior score, never a growing chain.
export function invite(s: Score, round: number, voice: number) {
  return 'R' + Math.min(9999, round + 1) + '_' + voice + '_' + pack(s)
}
export function readInvite(token: string) {
  const match = /^R([1-9]\d{0,3})_([0-3])_([\w-]+)$/.exec(token)
  return match
    ? { score: unpack(match[3]), round: +match[1], voice: +match[2] }
    : { score: unpack(token), round: 1, voice: 0 }
}
