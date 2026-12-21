import { art } from './art.ts'
import { pack, unpack, clamp, type Point, type Score, colors, ink, paper, keys, sample } from './score.ts'
import { sounds } from './choir.ts'
import { rate, render, expressionAt } from './sound.ts'

// History is local to the editor. Links and exported HTML only contain the published score.
export type Step = { before: string; after: string; lane: number; at?: number }
const key = 'wiggle.strokes.v1'
const histories = new Map<string, Step[]>()
export function historyFor(s: Score): Step[] {
  const id = pack(s)
  if (histories.has(id)) return histories.get(id)!
  if (typeof window === 'undefined') return []
  try {
    const records = JSON.parse(localStorage.getItem(key) || '[]')
    const found = records.find((r: { id: string }) => r.id === id)
    if (found && Array.isArray(found.steps) && found.steps.length <= 8) {
      for (const step of found.steps) {
        unpack(step.before)
        if (
          !unpack(step.after).tracks[step.lane]?.length ||
          (step.at !== undefined && !(step.at >= 0 && step.at <= 1))
        )
          return []
      }
      histories.set(id, found.steps)
      return found.steps
    }
  } catch {}
  return []
}
export function remember(old: Score, now: Score, stroke?: { lane: number; at?: number }) {
  const before = pack(old),
    after = pack(now)
  const same = JSON.stringify(old.tracks) === JSON.stringify(now.tracks)
  const steps = stroke
    ? [...historyFor(old), { before, after, ...stroke }].slice(-8)
    : same
      ? historyFor(old)
      : historyFor(now)
  if (!steps.length) return
  histories.set(after, steps)
  if (histories.size > 100) histories.delete(histories.keys().next().value!)
  if (typeof window === 'undefined') return
  try {
    const others = JSON.parse(localStorage.getItem(key) || '[]').filter((r: { id: string }) => r.id !== after)
    localStorage.setItem(key, JSON.stringify([{ id: after, steps }, ...others.slice(0, 15)]))
  } catch {
    /* A full shelf should not prevent drawing. */
  }
}
export function storyboard(s: Score, history: Step[]) {
  const steps = history.map((t) => ({
    before: unpack(t.before),
    after: unpack(t.after),
    lane: t.lane,
    at: t.at,
  }))
  if (steps.length) return steps
  let working = { ...s, tracks: s.tracks.map(() => [] as Point[]) }
  for (const [lane, tr] of s.tracks.entries()) {
    if (!tr.length) continue
    const before = structuredClone(working)
    working.tracks[lane] = tr
    steps.push({ before, after: structuredClone(working), lane, at: undefined })
  }
  return steps
}
export function makeFilm(s: Score) {
  const history = historyFor(s)
  const steps = storyboard(s, history)
  const full = render(s),
    bar = full.length
  const span = Math.round(bar / (steps.length <= 2 ? 2 : 4))
  const pcm = new Float32Array(span * steps.length + bar)
  steps.forEach(({ after, lane }, j) => {
    const take = render({
      ...s,
      tracks: after.tracks,
      muted: after.muted.map((m, k) => (k === lane ? false : m)),
    })
    const start = j * span
    for (let n = 0; n < span; n++) {
      const at = (bar + ((start + n - steps.length * span) % bar)) % bar
      pcm[start + n] = take[at] * Math.min(1, n / 380, (span - n) / 380)
    }
  })
  pcm.set(full, span * steps.length)
  for (let j = 0; j < 380; j++) {
    pcm[span * steps.length + j] *= j / 380
    pcm[pcm.length - 1 - j] *= j / 380
  }
  const duration = pcm.length / rate
  function draw(c: CanvasRenderingContext2D, time: number) {
    const w = c.canvas.width,
      h = c.canvas.height
    const index = Math.min(pcm.length - 1, Math.floor(time * rate))
    const step = steps[Math.floor(index / span)]
    const phase = ((((index - steps.length * span) % bar) + bar) % bar) / bar
    c.save()
    c.scale(w / 1440, h / 810)
    c.fillStyle = paper
    c.fillRect(0, 0, 1440, 810)
    c.save()
    c.translate(0, 88)
    if (step) {
      const { lane, before, after, at } = step
      const progress = clamp(((index % span) / span) * 1.13)
      const song = { ...s, tracks: after.tracks.slice(), muted: after.muted.slice() }
      song.muted[lane] = false
      const dest = after.tracks[lane]
      if (at === undefined) {
        const tip = sample(dest, progress)
        song.tracks[lane] = dest.map((p, i) => (i / (dest.length - 1) > progress ? tip : p))
      } else {
        const ease = progress * progress * (3 - 2 * progress)
        song.tracks[lane] = dest.map(([x, y], i) => {
          const [u, v] = before.tracks[lane][i] || dest[i]
          return [u + (x - u) * ease, v + (y - v) * ease]
        })
      }
      const pos = at ?? progress
      const y = sample(song.tracks[lane], pos)[1]
      art(
        c,
        1440,
        645,
        song,
        phase,
        true,
        false,
        { i: lane, y, ...expressionAt(s, lane, phase) },
        { time, reduced: false, position: pos },
      )
    } else art(c, 1440, 645, s, phase, true)
    c.restore()
    c.fillStyle = ink
    c.fillRect(0, 85, 1440, 3)
    c.font = '670 45px Fredoka'
    c.fillText('Wiggle Tape', 42, 60)
    c.textAlign = 'right'
    c.font = '540 35px Fredoka'
    c.fillText(s.title, 1398, 58, 970)
    c.fillStyle = step ? colors[step.lane] : '#ffdc80'
    c.fillRect(0, 733, 1440, 77)
    c.fillStyle = ink
    c.font = '580 35px Fredoka'
    c.textAlign = 'center'
    c.fillText(
      step
        ? Math.floor(index / span) +
            1 +
            ' / ' +
            steps.length +
            '   ·   ' +
            (step.at === undefined ? 'Draw ' : 'Bend ') +
            (s.synth ? keys : sounds)[step.lane]
        : 'Your turn. Which line would you change?',
      720,
      782,
    )
    c.fillRect(0, 803, 1440 * clamp(time / duration), 7)
    c.restore()
  }
  return { draw, pcm, duration, recorded: !!history.length, count: steps.length }
}
export type Film = ReturnType<typeof makeFilm>
