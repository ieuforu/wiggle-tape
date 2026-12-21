import { projected, unit } from './gesture.ts'
import { ink, paper, colors, sample, travel, type Score, type Point, clamp } from './score.ts'
import { expressionAt, type Player } from './sound.ts'
import { sounds } from './choir.ts'
type C = CanvasRenderingContext2D
function paint(c: C, fill: string, stroke = ink, w = 2.7) {
  if (fill) {
    c.fillStyle = fill
    c.fill()
  }
  if (stroke) {
    c.strokeStyle = stroke
    c.lineWidth = w
    c.stroke()
  }
}
function oval(c: C, x: number, y: number, rx: number, ry: number, fill: string, stroke = ink, w = 2.7) {
  c.beginPath()
  c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2)
  paint(c, fill, stroke, w)
}
function shape(c: C, d: string, fill = '', stroke = ink, w = 2.7) {
  let p = new Path2D(d)
  if (fill) {
    c.fillStyle = fill
    c.fill(p)
  }
  if (stroke) {
    c.strokeStyle = stroke
    c.lineWidth = w
    c.stroke(p)
  }
}
export function face(
  c: C,
  i: number,
  x: number,
  y: number,
  s: number,
  angle = 0,
  beat = 0,
  blink = false,
  open = 0,
  round = 0,
  look = 0,
  side = 0,
) {
  c.save()
  c.translate(x, y)
  c.rotate(angle)
  c.scale(s * (1 + (i === 1 ? 0.14 : -0.075) * beat), s * (1 + (i === 1 ? -0.04 : 0.12) * beat))
  c.lineCap = 'round'
  c.lineJoin = 'round'
  const col = colors[i]
  if (i === 0) {
    shape(
      c,
      'M-32 -4 Q-34 -38 -26 -35 L-10 -23 Q0 -26 12 -23 Q28 -38 31 -32 L32 -4 C49 37 -47 39 -32 -4Z',
      col,
    )
    shape(c, 'M-26 -19 L-26 -26 L-19 -20 M19 -20 L25 -26 L26 -19', '#ffb49b', '')
    shape(c, 'M-6 -21 l1 6 M1 -22 v5 M8 -21 l-1 5')
    shape(c, 'M-26 4 l-14 -3 M-26 10 l-12 3 M27 4 l13 -3 M27 10 l12 3', '', ink, 2)
  } else if (i === 1) {
    shape(c, 'M-32 -6 C-36 -32 -12 -38 -3 -22 L4 -22 C21 -39 36 -25 32 -7 C52 31 -49 42 -32 -6Z', col)
    oval(c, 0, 12 + open * 3, 24 + open * 4, 12 + open * 5, '#a5e9bc', '')
  } else if (i === 2) {
    shape(
      c,
      `M-21 -16 C${-47 - 12 * beat} ${-60 + beat * 12} -14 -62 -6 -22 L4 -22 C14 -62 ${46 + 14 * beat} ${-54 + beat * 8} 21 -16 C50 8 21 28 0 26 C-38 26 -45 2 -21 -16Z`,
      col,
    )
    shape(
      c,
      `M${-21 - 5 * beat} ${-39 + beat * 6} l6 11 M${20 + 5 * beat} ${-38 + beat * 5} l-6 11`,
      '',
      '#7250b9',
      4,
    )
  } else {
    shape(
      c,
      'M-31 -1 C-29 -14 -19 -21 -10 -23 Q-29 -44 -4 -35 Q0 -49 8 -35 Q24 -42 14 -22 C45 -10 40 27 1 26 C-19 26 -40 19 -31 -1Z',
      col,
    )
    for (const side of [1, -1]) {
      c.save()
      c.scale(side, 1)
      c.translate(28, 2)
      c.rotate(-1.25 * beat)
      shape(c, 'M0 -6 q22 9 7 16 l-8 -1', col)
      c.restore()
    }
  }
  const eyeY = i === 1 ? -15 : i === 3 ? -5 : -4
  for (let sign of [-1, 1]) {
    let eyeX = sign * (i === 1 ? 16 : 12)
    if (blink) shape(c, 'M' + (eyeX - 5) + ' ' + eyeY + ' q5 -5 10 0', '', ink, 3)
    else {
      if (i === 1 || i === 0) oval(c, eyeX, eyeY, 8.4, 10, paper, ink, 2)
      oval(c, eyeX + 0.5 + side, eyeY + 0.5 + look, i === 1 ? 4.4 : 3.8, i === 1 ? 5.8 : 6, ink, '')
      oval(c, eyeX + 1.8 + side, eyeY - 2 + look, 1.3, 1.3, '#fff', '')
    }
    oval(c, sign * 20, i === 1 ? 1 : 8, 4.5, 2.5, ['#ee4037', '#ffa395', '#ffafbb', '#ff9270'][i], '')
  }
  if (i === 3) {
    oval(c, 0, 8, 11 - round * 3, 5 + open * 6, '#ff8838', ink, 2.3)
    if (open > 0.08) {
      oval(c, 0, 8, 8 - round * 2, open * 7, ink, '')
      oval(c, 0, 8 + open * 4, 4 * open, open * 1.8, '#ff9e91', '')
    } else shape(c, 'M-9 7 q8 3 18 0', '', ink, 1.8)
  } else if (open > 0.075) {
    const rx = (i === 1 ? 8 : 4) + open * (i === 1 ? 9 : 6) - round * 3,
      ry = 1 + open * (i === 1 ? 9 : 8)
    oval(c, 0, 10, rx, ry, ink, '')
    oval(c, 0, 10 + ry * 0.49, rx * 0.64, ry * 0.32, '#ff8b89', '')
    if (i === 2 && open > 0.6) shape(c, 'M-3 3 h6 v3 h-6Z', paper, '')
  } else if (i === 0) shape(c, 'M-9 9 Q-5 16 0 8 Q4 16 9 9 M-2 6 h4 L0 8Z', '', ink, 2.3)
  else if (i === 1) shape(c, 'M-15 6 Q-4 18 15 5', '', ink, 2.7)
  else shape(c, 'M-5 7 Q0 14 5 7', '', ink, 2.5)
  c.restore()
}
function star(c: C, x: number, y: number, s: number, fill: string) {
  c.save()
  c.translate(x, y)
  c.scale(s, s)
  shape(c, 'M0 -14 Q2 -3 12 0 Q2 2 0 14 Q-1 3 -12 0 Q-2 -3 0 -14Z', fill, ink, 1.9)
  c.restore()
}
function note(c: C, x: number, y: number, s: number, angle: number) {
  c.save()
  c.translate(x, y)
  c.rotate(angle)
  c.scale(s, s)
  oval(c, -4, 7, 6, 4.7, ink, '')
  shape(c, 'M1 7 V-12 Q12 -10 11 -2 L1 -5Z', ink, ink, 2)
  c.restore()
}
function curve(tr: Point[]) {
  const path = new Path2D()
  path.moveTo(...tr[0])
  for (let j = 1; j < tr.length - 1; j++) {
    const [x, y] = tr[j],
      [a, b] = tr[j + 1]
    path.quadraticCurveTo(x, y, (x + a) / 2, (y + b) / 2)
  }
  path.lineTo(...tr.at(-1)!)
  return path
}
export function art(
  c: C,
  w: number,
  h: number,
  s: Score,
  phase: number,
  playing: boolean,
  exportMode = false,
  drawing?: Player['drawing'],
  interaction?: { time: number; pointer?: Point; focus?: number; position?: number; reduced: boolean },
) {
  c.save()
  c.lineCap = 'round'
  c.lineJoin = 'round'
  c.fillStyle = paper
  c.fillRect(0, 0, w, h)
  const u = unit(w, h)
  const gap = Math.max(17, 23 * u)
  c.fillStyle = '#e7e3d7'
  for (let x = (w % gap) / 2; x < w; x += gap)
    for (let y = (h % gap) / 2; y < h; y += gap) {
      c.beginPath()
      c.arc(x, y, 1.15 * Math.max(0.8, u), 0, 7)
      c.fill()
    }
  const visible = s.tracks.some((t) => t.length)
  if (!visible) {
    c.restore()
    return
  }
  const lift = playing ? Math.sin(phase * Math.PI * 8) * 3 : 0
  for (const [x, y, a] of [
    [0.09, 0.14, 0.9],
    [0.303, 0.51, 0.8],
    [0.67, 0.12, 0.85],
    [0.72, 0.86, 0.55],
    [0.965, 0.24, 0.72],
    [0.21, 0.9, 0.59],
  ]) {
    star(c, x * w, y * h, (a + lift * 0.025) * u, '#ffd04c')
  }
  for (const [x, y, a] of [
    [0.104, 0.55, -0.24],
    [0.42, 0.11, 0.25],
    [0.563, 0.323, 0.09],
    [0.91, 0.88, 0.22],
    [0.31, 0.91, -0.25],
  ]) {
    note(c, x * w, y * h + lift, u * 0.93, a)
  }
  const coords = s.tracks.map((tr) => tr.map((p) => projected(p, w, h, u)))
  const time = interaction?.time ?? (phase * 480) / s.bpm
  const idle = !!interaction && !interaction.reduced && !playing
  const centers = coords.map((tr, i) =>
    tr.length ? sample(tr, i === drawing?.i ? (interaction?.position ?? 1) : travel(phase)) : undefined,
  )
  const focus = drawing?.i ?? interaction?.focus
  const aim = focus !== undefined ? centers[focus] : interaction?.pointer
  coords.forEach((tr, i) => {
    if (!tr.length) return
    c.save()
    if (s.muted[i]) c.globalAlpha = 0.2
    const path = curve(tr)
    c.lineWidth = u * 30
    c.strokeStyle = ink
    c.stroke(path)
    c.lineWidth = u * 24
    c.strokeStyle = colors[i]
    c.stroke(path)
    // A different hand-printed pattern on each voice.
    const distance = tr.reduce(
      (l, [x, y], j) => (j ? l + Math.hypot(x - tr[j - 1][0], y - tr[j - 1][1]) : 0),
      0,
    )
    const count = Math.floor(distance / (u * [22, 27, 23, 22][i]))
    for (let j = 0; j < count; j++) {
      const t = (j + 0.18) / count,
        [x, y] = sample(tr, t),
        [a, b] = sample(tr, t + 0.012)
      c.save()
      c.translate(x, y)
      c.rotate(Math.atan2(b - y, a - x))
      c.scale(u, u)
      if (i === 0) oval(c, 0, j % 2 ? 3 : -3, 3.7, 3.7, '#ffb99f', '')
      if (i === 1) shape(c, 'M-4 -8 Q4 0 -4 8', '', '#168e73', 4.6)
      if (i === 2) shape(c, 'M-3 -8 L3 8', '', '#d9c6ff', 5)
      if (i === 3) {
        oval(c, -1, 0, 4, 4, '#f69421', '')
        oval(c, 4, 6, 1.8, 1.8, '#fff4b1', '')
      }
      c.restore()
    }
    c.restore()
  })
  // Paint the current singer last so another path cannot cover the mouth.
  const order = [0, 1, 2, 3].filter((i) => i !== drawing?.i)
  if (drawing) order.push(drawing.i)
  for (const i of order) {
    const tr = coords[i]
    if (!tr.length) continue
    const lead = drawing?.i === i ? drawing : undefined
    const live = !!lead || (playing && !s.muted[i])
    const t = lead ? (interaction?.position ?? 1) : travel(phase)
    const [x, y] = centers[i]!
    const near = centers.findIndex(
      (p, j) => p && j !== i && !s.muted[j] && Math.hypot(p[0] - x, p[1] - y) < 115 * u,
    )
    const mood = (time + 2.85 * i) % (11 + i * 0.5)
    const yawn =
      idle && mood > 9.5 && !lead && !aim ? Math.sin((Math.PI * (mood - 9.5)) / (1.5 + i * 0.5)) ** 2 : 0
    const target = aim ?? (near >= 0 ? centers[near] : idle && mood < 2 ? centers[(i + 1) % 4] : undefined)
    const side = target ? Math.tanh((target[0] - x) / 100) * 2.8 : 0
    const up = target ? Math.tanh((target[1] - y) / 110) * 2 : 0
    const breathe = idle && !lead ? Math.sin(time * 2.5 + i * 1.8) : 0
    const { pulse, open, round } =
      lead ?? (live ? expressionAt(s, i, phase) : { pulse: 0, open: 0, round: 0 })
    const height = 1 - (lead ? lead.y : sample(s.tracks[i], t)[1])
    const boost = lead ? 1.23 : 1.1 + breathe * 0.018 + (focus === i ? 0.06 : 0)
    c.save()
    if (s.muted[i]) c.globalAlpha = 0.4
    const headY = clamp(
      y - u * (2 + breathe * 2.9 + pulse * (i === 3 ? 13 : 6)),
      (i === 2 ? 57 : 46) * u * boost,
      h - 37 * u * boost,
    )
    const headX = clamp(x, 46 * u * boost, w - 46 * u * boost)
    const angle =
      [0.1, -0.14, -0.13, 0.13][i] +
      side * 0.038 +
      breathe * 0.048 +
      (live ? 0.14 * Math.sin((phase * 8 + i) * Math.PI) + (i % 2 === 0 ? 1 : -1) * 0.13 * pulse : 0)
    const blink =
      s.muted[i] ||
      (idle && !lead && (yawn > 0.28 || (time + i * 1.9) % (3.8 + i * 0.3) < 0.13)) ||
      (live && ((!lead && (phase + i * 0.185) % 1 < 0.035) || (open > 0.83 && height > 0.7)))
    if (lead) {
      c.beginPath()
      c.arc(headX, headY, (48 + pulse * 10) * u, 0, Math.PI * 2)
      c.fillStyle = colors[i] + '33'
      c.fill()
    }
    face(
      c,
      i,
      headX,
      headY,
      u * boost,
      angle,
      pulse,
      blink,
      Math.max(open, yawn * 0.86),
      yawn > 0.1 ? 1 : round,
      target ? up : live ? (0.5 - height) * 4 : 0,
      side,
    )
    if (near >= 0 && near < i && live && !s.muted[i]) {
      const other = centers[near]!
      c.save()
      c.translate((x + other[0]) / 2, Math.max(22 * u, Math.min(y, other[1]) - 53 * u))
      const size = (0.88 + 0.15 * Math.cos(time * 9)) * u
      c.scale(size, size)
      shape(c, 'M0 10 C-23 -3 -9 -17 0 -7 C9 -17 23 -3 0 10Z', '#ff7389', ink, 1.7)
      c.restore()
    }
    if (live && pulse > 0.42) {
      const side = headX > w - 92 * u ? -1 : 1
      note(c, headX + side * u * 49, headY - u * (26 + (1 - pulse) * 26), u * pulse * 1.16, 0.28)
    }
    if (lead && !s.synth) {
      const text = sounds[i] + '!'
      const label = clamp(u, 0.82, 1.35)
      const lx = clamp(headX, 56 * label, w - 56 * label)
      const ly = headY > 112 * label ? headY - 90 * label : headY + 70 * label
      c.translate(lx, ly)
      c.scale(label, label)
      c.rotate(-0.055 + 0.08 * pulse)
      c.beginPath()
      c.roundRect(-49, -17, 98, 34, 17)
      paint(c, paper, ink, 2.2)
      c.fillStyle = ink
      c.font = '600 21px Fredoka'
      c.textAlign = 'center'
      c.fillText(text, 0, 7)
    }
    c.restore()
  }
  if (exportMode) {
    c.fillStyle = ink
    c.font = '650 ' + u * 17 + 'px Fredoka'
    c.textAlign = 'right'
    c.fillText('Wiggle Tape', w - 20, h - 16)
  }
  c.restore()
}
