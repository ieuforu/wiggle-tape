// Run from the project root. Requires ffmpeg on PATH.
import { createCanvas, Path2D, GlobalFonts } from '@napi-rs/canvas'
import { art, face } from '../src/art.ts'
import { render, rate, expressionAt } from '../src/sound.ts'
import { startScore, travel, sample, ink, paper, colors } from '../src/score.ts'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
globalThis.Path2D = Path2D
GlobalFonts.registerFromPath(
  'node_modules/@fontsource-variable/fredoka/files/fredoka-latin-wght-normal.woff2',
  'Fredoka',
)
const w = 1280,
  h = 1080,
  fps = 30
const canvas = createCanvas(w, h),
  c = canvas.getContext('2d')
const song = { ...startScore(), bpm: 120, room: true, groove: 1 }
const lead = [0, 1, 3, 2]
const mux = spawn(
  'ffmpeg',
  [
    '-loglevel',
    'error',
    '-f',
    'rawvideo',
    '-pix_fmt',
    'rgba',
    '-s',
    w + 'x' + h,
    '-r',
    String(fps),
    '-i',
    'pipe:0',
    '-f',
    'f32le',
    '-ar',
    String(rate),
    '-ac',
    '1',
    '-i',
    'pipe:3',
    '-c:v',
    'libx264',
    '-pix_fmt',
    'yuv420p',
    '-crf',
    '17',
    '-preset',
    'veryfast',
    '-c:a',
    'aac',
    '-b:a',
    '160k',
    '-movflags',
    '+faststart',
    process.argv[2] || 'Wiggle-Tape.mp4',
  ],
  { stdio: ['pipe', 'ignore', 'inherit', 'pipe'] },
)
const done = once(mux, 'exit')
for (let chapter = 0; chapter < 4; chapter++) {
  const voice = lead[chapter]
  const full = { ...song, tracks: song.tracks.map((tr, i) => (lead.indexOf(i) <= chapter ? tr : [])) }
  const pcm = render(full)
  for (let j = 0; j < 320; j++) {
    pcm[j] *= j / 320
    pcm[pcm.length - 1 - j] *= j / 320
  }
  mux.stdio[3].write(Buffer.from(pcm.buffer))
  for (let j = 0; j < fps * 4; j++) {
    const phase = j / (fps * 4)
    const t = travel(phase)
    const visible = full.tracks.slice()
    if (phase < 0.5) {
      const tr = full.tracks[voice],
        p = sample(tr, t)
      visible[voice] = tr.map((q, k) => (k / 47 < t ? p : q))
    }
    c.fillStyle = paper
    c.fillRect(0, 0, w, h)
    c.save()
    c.translate(0, 144)
    const singing =
      phase < 0.5
        ? { i: voice, y: sample(full.tracks[voice], t)[1], ...expressionAt(full, voice, phase) }
        : undefined
    art(c, w, 742, { ...full, tracks: visible }, phase, true, false, singing, {
      time: (chapter + phase) * 4,
      position: t,
      reduced: false,
    })
    c.restore()
    c.fillStyle = ink
    c.fillRect(0, 140, w, 4)
    c.fillRect(0, 886, w, 4)
    c.font = 'bold 59px Fredoka'
    c.textAlign = 'left'
    c.fillText('Wiggle Tape', 48, 91)
    c.font = 'bold 30px Fredoka'
    c.textAlign = 'center'
    c.fillText('ROUND ' + (chapter + 1) + ' / 4', 666, 84)
    for (let i = 0; i < 4; i++) {
      c.save()
      c.globalAlpha = i <= chapter ? 1 : 0.2
      face(
        c,
        lead[i],
        876 + 96 * i,
        75,
        0.92,
        0,
        i === chapter ? 0.65 * Math.abs(Math.sin(phase * 8 * Math.PI)) : 0,
        i > chapter,
      )
      c.restore()
    }
    c.fillStyle = colors[voice]
    c.fillRect(0, 890, w, 190)
    c.fillStyle = ink
    c.textAlign = 'center'
    c.font = 'bold 55px Fredoka'
    const caption = [
      'Draw a line. Make it meow.',
      'Pass it on. Add a frog.',
      'Give the chick a beat.',
      'Let the bunny sing.',
    ][chapter]
    c.fillText(chapter === 3 && phase > 0.52 ? 'Your turn. Remix a voice!' : caption, w / 2, 972)
    c.fillStyle = ink
    c.font = 'bold 32px Fredoka'
    c.fillText('wiggle.selena.ink', w / 2, 1033)
    c.fillRect(0, 1071, (w * (chapter + phase)) / 4, 9)
    if (!mux.stdin.write(canvas.data())) await once(mux.stdin, 'drain')
  }
}
mux.stdin.end()
mux.stdio[3].end()
const [code] = await done
process.exitCode = code ?? 1
