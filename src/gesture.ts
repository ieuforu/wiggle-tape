import { clamp, sample, travel, type Point, type Score } from './score.ts'

export const unit = (w: number, h: number) => clamp(Math.min(w / 1050, h / 398), 0.53, 1.52)
export const projected = ([x, y]: Point, w: number, h: number, u = unit(w, h)): Point => [
  clamp(x * w, 53 * u, w - 53 * u),
  clamp(y * h, 68 * u, h - 35 * u),
]
export interface Pick {
  lane: number
  pos: number
  head: boolean
}
export function pick(s: Score, w: number, h: number, p: Point, phase: number): Pick | null {
  const u = unit(w, h),
    x = p[0] * w,
    y = p[1] * h
  let near: Pick | null = null,
    best = Math.max(14, 17 * u),
    headBest = Math.max(23, 42 * u)
  let head: Pick | null = null
  s.tracks.forEach((tr, lane) => {
    if (!tr.length) return
    const pts = tr.map((v) => projected(v, w, h, u))
    const pos = travel(phase) * (pts.length - 1)
    const [hx, hy] = sample(pts, travel(phase)),
      d = Math.hypot(x - hx, y - hy + 5 * u)
    if (d < headBest) {
      headBest = d
      head = { lane, pos, head: true }
    }
    for (let j = 1; j < pts.length; j++) {
      const [ax, ay] = pts[j - 1],
        dx = pts[j][0] - ax,
        dy = pts[j][1] - ay
      const t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1))
      const dist = Math.hypot(x - ax - dx * t, y - ay - dy * t)
      if (dist < best) {
        best = dist
        near = { lane, pos: j - 1 + t, head: false }
      }
    }
  })
  return head ?? near
}
// Keep the order of notes and the rest of the drawing intact. A raised cosine
// gives the edit a flat tangent where the deformed segment meets the original.
export function pull(tr: Point[], pos: number, from: Point, to: Point): Point[] {
  return tr.map(([x, y], j) => {
    const d = Math.abs(j - pos)
    if (d >= 9) return [x, y]
    const weight = (1 + Math.cos((Math.PI * Math.max(0, d - 0.9)) / 8.1)) / 2
    return [clamp(x + weight * (to[0] - from[0])), clamp(y + weight * (to[1] - from[1]))]
  })
}
