// Pre-render the same faces and lettering as the editor for Go's social cards.
import { createCanvas, GlobalFonts, Path2D } from '@napi-rs/canvas'
import { mkdirSync, writeFileSync } from 'node:fs'
import { face, art } from '../src/art.ts'
import { ink, paper, colors, startScore, pack } from '../src/score.ts'
globalThis.Path2D = Path2D
GlobalFonts.registerFromPath(
  'node_modules/@fontsource-variable/fredoka/files/fredoka-latin-wght-normal.woff2',
  'Fredoka',
)
mkdirSync('build', { recursive: true })
function png(name, canvas) {
  writeFileSync('build/' + name + '.png', canvas.toBuffer('image/png'))
}
for (let i = 0; i < 4; i++) {
  const head = createCanvas(120, 120)
  face(head.getContext('2d'), i, 60, 69, 1.25, i % 2 ? 0.09 : -0.09, 0.6, false, 0.65)
  png('face' + i, head)
  const hint = createCanvas(1200, 630)
  const brush = hint.getContext('2d')
  const x = i < 2 ? 125 : 704,
    y = i % 2 ? 410 : 225
  brush.strokeStyle = colors[i]
  brush.lineWidth = 10
  brush.lineCap = 'round'
  brush.setLineDash([9, 19])
  brush.beginPath()
  brush.moveTo(x, y)
  brush.bezierCurveTo(x + 155, y - 158, x + 247, y + 157, x + 391, y - 7)
  brush.stroke()
  brush.setLineDash([])
  brush.strokeStyle = ink
  brush.lineWidth = 4
  brush.fillStyle = colors[i]
  brush.beginPath()
  brush.arc(x + 391, y - 7, 13, 0, Math.PI * 2)
  brush.fill()
  brush.stroke()
  face(brush, i, x, y, 1.25, -0.16, 0.4, false, 0.14)
  png('hint' + i, hint)
}
const s = startScore()
for (let i = 0; i <= 4; i++) {
  const card = createCanvas(1200, 630)
  const c = card.getContext('2d')
  c.fillStyle = paper
  c.fillRect(0, 0, 1200, 630)
  c.fillStyle = ink
  c.font = 'bold 54px Fredoka'
  c.fillText('Wiggle Tape', 40, 63)
  c.font = 'bold 28px Fredoka'
  c.textAlign = 'right'
  c.fillText('Draw a line. Make it sing.', 1160, 57)
  c.fillRect(0, 88, 1200, 3)
  c.fillRect(0, 548, 1200, 3)
  if (i === 4) {
    c.save()
    c.translate(0, 91)
    art(c, 1200, 457, s, 0.12, true)
    c.restore()
  } else {
    c.fillStyle = '#e7e3d7'
    for (let y = 103; y < 548; y += 24) for (let x = 12; x < 1200; x += 24) c.fillRect(x, y, 2, 2)
    for (const [x, y, angle] of [
      [620, 159, 0.12],
      [272, 334, -0.25],
      [960, 318, 0.2],
      [1080, 475, -0.2],
      [74, 306, 0.26],
    ]) {
      c.save()
      c.translate(x, y)
      c.rotate(angle)
      c.fillStyle = ink
      c.beginPath()
      c.ellipse(0, 0, 10, 7, -0.6, 0, Math.PI * 2)
      c.fill()
      c.fillRect(5, -29, 5, 29)
      c.rotate(0.32)
      c.fillRect(0, -31, 15, 6)
      c.restore()
    }
  }
  c.fillStyle = colors[i] || '#ffda76'
  c.fillRect(0, 551, 1200, 79)
  c.textAlign = 'center'
  c.fillStyle = ink
  c.font = 'bold 34px Fredoka'
  c.fillText(
    i === 4
      ? 'Four voices. One is yours.'
      : 'Your turn! Draw the ' + ['cat', 'frog', 'bunny', 'chick'][i] + ' part.',
    600,
    602,
  )
  png(i === 4 ? 'home' : 'card' + i, card)
}
// Only these authored scores ship. Never read a developer's local database.
const entries = []
function seed(id, title, parts, voice, parent = null, fx = {}) {
  const tr = s.tracks.map((p, i) => (parts.includes(i) ? p : []))
  entries.push({ id, voice, parent, song: pack({ ...s, tracks: tr, title, ...fx }) })
}
seed('a000000000000001', 'First meow', [0], 1, null, { bpm: 120, room: true, groove: 1 })
seed('a000000000000002', 'Frog duet', [0, 1], 2, entries[0].id, { bpm: 120, room: true, groove: 1 })
seed('a000000000000003', 'Moon chorus', [0, 1, 2], 3, entries[1].id, { scale: 2, room: true, bpm: 92 })
seed('a000000000000004', 'Sunny chorus', [0, 1, 3], 2, entries[1].id, { scale: 1, harmony: true, bpm: 118 })
seed('a000000000000005', 'Meow & beats', [0, 3], 1, entries[0].id, { groove: 2 })
seed('a000000000000006', 'One more voice', [1, 2, 3], 0, null, { scale: 1, room: true, bpm: 102 })
writeFileSync('build/studio.json', JSON.stringify(entries))
