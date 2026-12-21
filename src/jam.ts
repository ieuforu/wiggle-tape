import { clamp, colors, ink, paper, resample, startScore, type Score, type Point } from './score.ts'
import { face } from './art.ts'
import { unit } from './gesture.ts'
export function dateKey(d = new Date()) {
  return (
    d.getFullYear() +
    '-' +
    String(d.getMonth() + 1).padStart(2, '0') +
    '-' +
    String(d.getDate()).padStart(2, '0')
  )
}
export function daily(day: string) {
  const n = Math.floor(Date.parse(day + 'T00:00:00Z') / 86400000)
  const lane = Math.abs(n) % 4
  const s = startScore()
  s.title = 'Daily jam · ' + day.slice(5).replace('-', '/')
  s.room = true
  s.scale = 1 + (Math.abs(n) % 2)
  s.groove = Math.abs(n) % 3
  s.bpm = 90 + (Math.abs(n * 7) % 29)
  s.tracks = s.tracks.map((points, i) =>
    i === lane
      ? []
      : resample(points.map(([x, y], k) => [x, clamp(y + 0.046 * Math.sin(k / 5 + n * 3 + i), 0.1, 0.9)])),
  )
  return { score: s, lane }
}
export function guide(
  c: CanvasRenderingContext2D,
  w: number,
  h: number,
  i: number,
  time: number,
  reduced: boolean,
) {
  const u = unit(w, h),
    label = clamp(w / 75, 13, 20)
  const left = [0.075, 0.085, 0.574, 0.663][i],
    right = [0.423, 0.478, 0.919, 0.919][i]
  const y = [0.26, 0.716, 0.274, 0.736][i] * h
  const path = (t: number): Point => [(left + (right - left) * t) * w, y + h * 0.058 * Math.sin(t * 6.28)]
  c.save()
  c.setLineDash([5 * u, 9 * u])
  c.lineDashOffset = -time * 14
  c.beginPath()
  for (let j = 0; j <= 80; j++) c.lineTo(...path(j / 80))
  c.strokeStyle = colors[i]
  c.lineWidth = Math.max(2, u * 4)
  c.lineCap = 'round'
  c.stroke()
  c.setLineDash([])
  const [x0, y0] = path(0),
    [x1, y1] = path(1)
  face(c, i, x0, y0, Math.min(u * 0.92, w * 0.0013), -0.1, 0.35 + 0.3 * Math.sin(time * 3))
  c.beginPath()
  c.arc(x1, y1, 6 * u, 0, Math.PI * 2)
  c.fillStyle = colors[i]
  c.fill()
  const t = reduced ? 0.6 : (time * 0.46) % 1
  const [x, y2] = path(t)
  c.beginPath()
  c.arc(x, y2, 7 * u, 0, Math.PI * 2)
  c.fillStyle = paper
  c.fill()
  c.lineWidth = 2
  c.strokeStyle = ink
  c.stroke()
  c.fillStyle = ink
  c.font = '560 ' + label + 'px Fredoka'
  c.textAlign = 'center'
  const text = w < 600 ? 'Draw here' : 'Draw the ' + ['cat', 'frog', 'bunny', 'chick'][i] + ' part'
  const mid = (x0 + x1) / 2
  const ty = y - Math.min(h * 0.114, 60)
  const tw = c.measureText(text).width + 25
  c.beginPath()
  c.roundRect(mid - tw / 2, ty - label * 0.95, tw, label * 1.85, label)
  c.fillStyle = paper
  c.fill()
  c.strokeStyle = ink
  c.lineWidth = 1.8
  c.stroke()
  c.fillStyle = ink
  c.fillText(text, mid, ty + label * 0.28)
  c.restore()
}
