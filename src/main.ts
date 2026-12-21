import { remember } from './replay.ts'
import { preview } from './preview.ts'
import { daily, dateKey, guide } from './jam.ts'
import { clearAudition, enabled, social, postOption, tapeID, wall } from './wall.ts'
import { pick, pull, type Pick } from './gesture.ts'
import { grooves, scales } from './music.ts'
import './style.css'
import {
  type Score,
  type Point,
  startScore,
  randomScore,
  pack,
  unpack,
  invite,
  readInvite,
  clamp,
  keys,
  colors,
  resample,
} from './score.ts'
import { art, face } from './art.ts'
import { Player } from './sound.ts'
import { sounds } from './choir.ts'
import { save, wav, movie } from './export.ts'
import { icon } from './icons.ts'

const $ = (q: string) => document.querySelector<HTMLElement>(q)!
const embedded = $('meta[name=score]')?.getAttribute('content')
const portable = document.documentElement.cloneNode(true) as HTMLElement
portable
  .querySelectorAll(
    'meta[name="creator"],meta[name="score"],meta[name="wall"],meta[name="tape-id"],meta[name="twitter:card"],meta[property^="og:"]',
  )
  .forEach((el) => el.remove())
portable.querySelector('title')!.textContent = 'Wiggle Tape · Draw a song'
const shell = '<!doctype html>\n' + portable.outerHTML
const canvas = $('#paper') as HTMLCanvasElement,
  ctx = canvas.getContext('2d')!
const dialog = $('dialog') as HTMLDialogElement,
  body = $('#body')
const bpm = $('.tempo input') as HTMLInputElement
const player = new Player()
const past: Score[] = [],
  future: Score[] = []
let score = startScore(),
  active = 0,
  draft: Point[] | null = null,
  pointer = -1,
  toastId = 0,
  frame = 0
let library: string[] = []
let resumable: Score | null = null
let drag: Pick | null = null,
  hover: Pick | null = null,
  mouse: Point | undefined,
  origin: Point = [0, 0],
  moved = false,
  releaseTimer = 0,
  idleTimer = 0
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const clone = (s: Score) => structuredClone(s)
const toast = (s: string) => {
  $('#toast').textContent = s
  clearTimeout(toastId)
  toastId = window.setTimeout(() => ($('#toast').textContent = ''), 3400)
}
const local = location.protocol === 'file:' || ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)
const day = dateKey()
const draftKey = 'wiggle.v1.draft'
let relay: ReturnType<typeof readInvite> | null = null,
  original = false,
  storedKey = draftKey
let jam = false
function dayJam() {
  const seed = daily(day)
  storedKey = draftKey + '.jam.' + day
  score = seed.score
  active = seed.lane
  jam = true
  try {
    const old = localStorage.getItem(storedKey)
    if (old) score = unpack(old)
  } catch {}
}
$('#daily').onclick = () => {
  if (jam) {
    location.assign(location.pathname)
    return
  }
  if (location.protocol === 'file:') {
    const url = new URL(location.href)
    url.hash = ''
    url.search = '?jam=today'
    location.assign(url.href)
  } else location.assign('/?jam=today')
}
$('#replay').onclick = () => {
  player.pause()
  ui()
  preview(current(), dialog, modal)
}
function setInvite(token: string) {
  const parsed = readInvite(token)
  jam = false
  relay = parsed
  active = parsed.voice
  original = false
  storedKey = draftKey + '.' + (tapeID() || token)
  score = clone(parsed.score)
  resumable = null
  try {
    const copy = localStorage.getItem(storedKey)
    if (copy && copy !== pack(score)) resumable = unpack(copy)
  } catch {}
}
function current() {
  return original && relay ? relay.score : score
}
function leaveRelay() {
  if (!relay) return
  if (original) {
    original = false
    if (player.playing) player.play(score)
  }
  if (tapeID()) {
    history.replaceState(null, '', '/')
    document.title = 'Wiggle Tape · Draw a song'
  }
  relay = null
  storedKey = draftKey
  if (location.hash.startsWith('#t=') && location.protocol !== 'file:')
    history.replaceState(null, '', location.href.split('#')[0])
}
$('#leave').onclick = () => {
  if (!library.includes(pack(score))) library.unshift(pack(score))
  leaveRelay()
  store()
  ui()
  toast('Mix saved to My tapes')
}
$('#resume').onclick = () => {
  if (!resumable) return
  const previous = resumable
  resumable = null
  change((s) => Object.assign(s, previous), true)
}
$('#compare').onclick = () => {
  if (!relay) return
  original = !original
  player.play(current())
  ui()
}
function store() {
  try {
    if (relay && resumable) {
      const old = pack(resumable)
      if (old !== pack(score) && !library.includes(old)) library.unshift(old)
      resumable = null
    }
    localStorage.setItem(storedKey, pack(score))
    localStorage.setItem('wiggle.v1.shelf', JSON.stringify(library))
  } catch {
    toast('Storage unavailable. Save a tape file to keep your music.')
  }
}
function modal(title: string, markup: string) {
  clearAudition()
  $('h2').textContent = title
  body.innerHTML = markup
  if (!dialog.open) dialog.showModal()
  dialog.scrollTop = 0
}
document
  .querySelectorAll<HTMLElement>('[data-i]')
  .forEach((el) => el.insertAdjacentHTML('afterbegin', icon(el.dataset.i!)))
$('#wall').hidden = !enabled
function browse(id?: string) {
  player.pause()
  ui()
  wall(modal, id)
}
$('#wall').onclick = () => browse()
$('#tree').onclick = () => browse(tapeID())
dialog.addEventListener('close', clearAudition)
$('#close').onclick = () => dialog.close()
$('#beats').innerHTML = '<span></span>'.repeat(8)
const lamps = Array.from(document.querySelectorAll('#beats span'))
const voices = keys.map((name, i) => {
  const box = document.createElement('div')
  box.className = 'voice'
  box.style.setProperty('--color', colors[i])
  box.innerHTML =
    '<button class="track"><canvas width="112" height="112"></canvas>' +
    '<span>' +
    name +
    '</span>' +
    '</button><button class="mute"></button>'
  $('#voices').append(box)
  const c = box.querySelector('canvas')!.getContext('2d')!
  face(c, i, 56, i < 2 ? 61 : 68, 1.26, -0.08)
  box.querySelector('button')!.onclick = () => {
    active = i
    ui()
  }
  box.querySelector<HTMLButtonElement>('.mute')!.onclick = () =>
    change((s) => {
      s.muted[i] = !s.muted[i]
    })
  return box
})
function ui() {
  const synth = !!current().synth
  $('#choir').setAttribute('aria-pressed', String(!synth))
  $('#synth').setAttribute('aria-pressed', String(synth))

  $('#title').textContent = current().title
  bpm.value = String(current().bpm)
  $('#tree').hidden = !tapeID()
  $('#relay').hidden = !relay
  if (relay) {
    const changed = pack(score) !== pack(relay.score)
    $('#resume').hidden = !resumable || changed
    $('#task').textContent =
      (tapeID() && $('meta[name=creator]')
        ? $('meta[name=creator]').getAttribute('content')!.slice(0, 24) + ' · '
        : '') +
      'Round ' +
      relay.round +
      ' · ' +
      (original
        ? 'Listening to original'
        : changed
          ? 'Your take · Pass it on!'
          : 'Your turn on ' + (synth ? keys : sounds)[relay.voice])
    $('#compare').textContent = original ? 'Hear mine' : 'Hear original'
    $('#compare').hidden = !changed
    $('#relay').style.setProperty('--accent', colors[relay.voice])
  }
  const canPlay = current().tracks.some((t, i) => t.length && !current().muted[i])
  if (!canPlay) {
    player.pause()
    player.paused = 0
  }
  $('#play').innerHTML = icon(player.playing ? 'pause' : 'play')
  $('#play').setAttribute('aria-label', player.playing ? 'Pause' : 'Play')
  for (const [q, off] of Object.entries({
    play: !canPlay,
    export: !canPlay,
    replay: !canPlay,
    undo: !past.length,
    redo: !future.length,
    slower: score.bpm === 60,
    faster: score.bpm === 180,
    clear: !score.tracks.some((t) => t.length),
  })) {
    ;($('#' + q) as HTMLButtonElement).disabled = off
  }
  if ($('#daily').dataset.jam !== String(jam)) {
    $('#daily').dataset.jam = String(jam)
    $('#daily').innerHTML = icon('sun') + (jam ? 'My studio' : 'Daily jam')
  }
  $('#hint').style.setProperty('--swatch', colors[active])
  $('#hint').textContent = score.tracks[active].length
    ? 'Tap a face. Pull a line. Draw on blank paper to replace a part.'
    : 'Draw your part, then pass the tape.'
  $('#mix').classList.toggle('tuned', !!(score.scale || score.groove || score.room || score.harmony))
  voices.forEach((box, i) => {
    box.querySelector('span')!.textContent = synth ? keys[i] : sounds[i]
    box.classList.toggle('on', i === active)
    box.classList.toggle('silent', score.muted[i] || !score.tracks[i].length)
    box.querySelector('button')!.setAttribute('aria-pressed', String(i === active))
    const b = box.querySelector<HTMLButtonElement>('.mute')!
    b.innerHTML = icon(score.muted[i] ? 'mute' : 'sound')
    b.title = (score.muted[i] ? 'Unmute ' : 'Mute ') + (synth ? keys : sounds)[i]
    b.setAttribute('aria-label', b.title)
  })
  paint()
}
function paint() {
  clearTimeout(idleTimer)
  cancelAnimationFrame(frame)
  frame = 0
  const w = canvas.clientWidth,
    h = canvas.clientHeight,
    dpr = Math.min(2, devicePixelRatio)
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr)
    canvas.height = Math.round(h * dpr)
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  const phase = player.phase
  let display = current()
  if (draft) {
    display = clone(score)
    display.tracks[active] = drag ? draft : resample(draft)
    display.muted[active] = false
  }
  $('#empty').hidden = display.tracks.some((t) => t.length > 0)
  art(ctx, w, h, display, phase, player.playing, false, player.drawing, {
    time: performance.now() / 1000,
    pointer: mouse,
    focus: hover?.lane,
    position: drag ? drag.pos / 47 : undefined,
    reduced: reduced.matches,
  })
  if (!draft && !original && !display.tracks[active].length && display.tracks.some((tr) => tr.length))
    guide(ctx, w, h, active, reduced.matches ? 0 : performance.now() / 1000, reduced.matches)
  if (hover && !draft && !player.playing && mouse && !hover.head) {
    ctx.beginPath()
    ctx.arc(mouse[0], mouse[1], 8, 0, Math.PI * 2)
    ctx.lineWidth = 2
    ctx.strokeStyle = '#211f1b'
    ctx.fillStyle = 'white'
    ctx.fill()
    ctx.stroke()
  }
  const beat = Math.floor(phase * 8)
  lamps.forEach((el, i) => (el.className = i === beat ? 'now' : i < beat ? 'lit' : ''))
  if (!document.hidden) {
    if (player.playing || draft) frame = requestAnimationFrame(paint)
    else if (!reduced.matches && !dialog.open) idleTimer = window.setTimeout(paint, 60)
  }
}
function install(s: Score, play = player.playing) {
  original = false
  score = unpack(pack(s))
  if (play && score.tracks.some((t, i) => t.length && !score.muted[i])) player.play(score)
  store()
  ui()
}
function change(edit: (s: Score) => void, play = player.playing, stroke?: { lane: number; at?: number }) {
  const s = clone(score)
  edit(s)
  if (pack(s) === pack(score)) return
  remember(score, s, stroke)
  past.push(score)
  if (past.length > 80) past.shift()
  future.length = 0
  install(s, play)
}
function restore(from: Score[], to: Score[]) {
  const s = from.pop()
  if (!s) return
  to.push(score)
  install(s)
}
$('#choir').onclick = () => setMode(false)
$('#synth').onclick = () => setMode(true)
function setMode(synth: boolean) {
  if (original) {
    original = false
    if (player.playing) player.play(score)
  }
  if (!!score.synth === synth) {
    ui()
    return
  }
  change((s) => {
    s.synth = synth
  }, true)
}
$('#undo').onclick = () => restore(past, future)
$('#redo').onclick = () => restore(future, past)
$('#clear').onclick = () => {
  change((s) => {
    s.tracks = keys.map(() => [])
    s.muted.fill(false)
  })
  toast('Canvas cleared · Undo to restore')
}
$('#mix').onclick = () => {
  modal('Shape the sound', '<div id="tuning"></div><button id="doneMix" class="black">Done</button>')
  const controls = $('#tuning')
  function group(title: string, values: string[], field: 'scale' | 'groove' | 'harmony' | 'room') {
    const label = document.createElement('strong')
    label.textContent = title
    const row = document.createElement('div')
    row.className = 'choices'
    const set = () =>
      Array.from(row.children).forEach((el, i) =>
        el.setAttribute('aria-pressed', String(i === Number(score[field] || 0))),
      )
    values.forEach((name, i) => {
      const b = document.createElement('button')
      b.textContent = name
      b.onclick = () => {
        change((s) => {
          if (field === 'scale' || field === 'groove') s[field] = i
          else s[field] = !!i
        }, true)
        set()
      }
      row.append(b)
    })
    set()
    controls.append(label, row)
  }
  group('Scale', scales, 'scale')
  group('Rhythm', grooves, 'groove')
  group('Vocals & keys', ['Solo', 'Harmony'], 'harmony')
  group('Space', ['Dry', 'Room'], 'room')
  $('#doneMix').onclick = () => dialog.close()
}
$('#shuffle').onclick = () => {
  change((s) => Object.assign(s, randomScore(), { synth: score.synth }), true)
}
$('#play').onclick = () => {
  if (player.playing) player.pause()
  else player.play(current())
  ui()
}
function tempo(n: number) {
  change((s) => {
    s.bpm = clamp(Math.round(n || score.bpm), 60, 180)
  })
  bpm.value = String(score.bpm)
}
$('#slower').onclick = () => tempo(score.bpm - 4)
$('#faster').onclick = () => tempo(score.bpm + 4)
bpm.onchange = () => tempo(+bpm.value)
bpm.onkeydown = (e) => {
  if (e.key === 'Enter') bpm.blur()
}
function point(e: PointerEvent): Point {
  const r = canvas.getBoundingClientRect()
  return [clamp((e.clientX - r.left) / r.width), clamp((e.clientY - r.top) / r.height)]
}
function begin(p: Point, hit: Pick | null = null) {
  if (original) {
    original = false
    if (player.playing) player.play(score)
    ui()
  }
  origin = p
  drag = hit
  moved = false
  hover = null
  if (hit) active = hit.lane
  draft = hit ? score.tracks[active].slice() : [p]
  canvas.classList.add('drawing')
  player.begin(active, p[1], score)
  ui()
}
function move(p: Point) {
  if (!draft) return
  if (drag) {
    if (
      !moved &&
      Math.hypot((p[0] - origin[0]) * canvas.clientWidth, (p[1] - origin[1]) * canvas.clientHeight) < 5
    )
      return
    moved = true
    draft = pull(score.tracks[active], drag.pos, origin, p)
  } else draft.push(p)
  player.bend(p[1])
}
function stopStroke() {
  clearTimeout(releaseTimer)
  releaseTimer = 0
  drag = null
  draft = null
  pointer = -1
  canvas.classList.remove('drawing')
  player.end()
}
function cancel() {
  if (!draft) return
  stopStroke()
  paint()
}
function finish() {
  if (!draft) return
  if (drag && !moved) {
    pointer = -1
    releaseTimer = window.setTimeout(cancel, 170)
    return
  }
  const stroke = { lane: active, at: drag ? drag.pos / 47 : undefined }
  const tr = drag ? draft : resample(draft)
  stopStroke()
  const previous = score
  change(
    (s) => {
      s.tracks[active] = tr
      s.muted[active] = false
    },
    true,
    stroke,
  )
  if (score === previous && !player.playing) {
    player.play(score)
    ui()
  }
}
function hitAt(p: Point) {
  return pick(score, canvas.clientWidth, canvas.clientHeight, p, player.phase)
}
canvas.onpointerleave = () => {
  hover = null
  mouse = undefined
  canvas.style.cursor = ''
  if (!draft) paint()
}
canvas.onpointerdown = (e) => {
  if (releaseTimer) cancel()
  if (e.button !== 0 || draft) return
  canvas.setPointerCapture(e.pointerId)
  pointer = e.pointerId
  begin(point(e), hitAt(point(e)))
}
canvas.onpointermove = (e) => {
  if (!draft) {
    const p = point(e)
    hover = hitAt(p)
    mouse = [p[0] * canvas.clientWidth, p[1] * canvas.clientHeight]
    canvas.style.cursor = hover ? 'grab' : ''
    if (!player.playing && !frame) frame = requestAnimationFrame(paint)
    return
  }
  if (e.pointerId !== pointer) return
  const p = point(e),
    a = draft.at(-1)!
  if (drag || Math.hypot(a[0] - p[0], a[1] - p[1]) > 0.003) move(p)
}
canvas.onpointerup = (e) => {
  if (e.pointerId === pointer) finish()
}
canvas.onlostpointercapture = canvas.onpointercancel = (e) => {
  if (e.pointerId === pointer) cancel()
}
window.addEventListener('blur', cancel)
dialog.addEventListener('close', paint)
window.addEventListener('pagehide', cancel)
document.addEventListener('visibilitychange', () => {
  if (document.hidden) cancel()
  else paint()
})
document.addEventListener(
  'pointerdown',
  (e) => {
    if (draft && e.target !== canvas) cancel()
  },
  true,
)
canvas.onblur = () => {
  if (pointer < 0) cancel()
}
document.addEventListener('keydown', (e) => {
  if (dialog.open || e.target instanceof HTMLInputElement) return
  if (e.key === 'Escape') {
    cancel()
    return
  }
  if (e.target === canvas && pointer < 0 && !releaseTimer) {
    if (e.key === 'Enter') {
      if (draft) finish()
      else {
        begin([0.5, 0.5])
      }
      return
    }
    if (e.key.startsWith('Arrow') && draft) {
      e.preventDefault()
      const [x, y] = draft.at(-1)!
      move([
        clamp(x + (+(e.key === 'ArrowRight') - +(e.key === 'ArrowLeft')) * 0.04),
        clamp(y + (+(e.key === 'ArrowDown') - +(e.key === 'ArrowUp')) * 0.06),
      ])
      paint()
      return
    }
  }
  if (draft) return
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
    e.preventDefault()
    $(e.shiftKey ? '#redo' : '#undo').click()
  } else if (
    e.code === 'Space' &&
    !(e.target instanceof HTMLButtonElement && e.target.matches(':focus-visible'))
  ) {
    e.preventDefault()
    $('#play').click()
  } else if (/^[1-4]$/.test(e.key)) {
    active = +e.key - 1
    ui()
  }
})
$('#rename').onclick = () => {
  modal('Name your tape', '<input maxlength="32" aria-label="Tape name"><button class="black">Done</button>')
  const input = body.querySelector('input')!
  input.value = score.title
  input.select()
  body.querySelector('button')!.onclick = () => {
    change((s) => (s.title = input.value.trim() || 'Untitled'))
    dialog.close()
  }
  input.onkeydown = (e) => {
    if (e.key === 'Enter') body.querySelector('button')!.click()
  }
}
function loadTape(s: Score) {
  player.pause()
  player.paused = 0
  active = 0
  leaveRelay()
  if (jam) {
    jam = false
    storedKey = draftKey
    if (location.protocol !== 'file:') history.replaceState(null, '', location.pathname)
  }
  change((t) => Object.assign(t, unpack(pack(s))), false)
  dialog.close()
  ui()
}
function shelf() {
  modal(
    'My tapes',
    '<p>Your current draft saves automatically on this device. Save a copy before starting another mix.</p><div class="row"><button id="keep" class="black">Save a copy</button><button id="new">Blank tape</button></div>',
  )
  $('#keep').onclick = () => {
    const p = pack(score)
    if (!library.includes(p)) {
      library.unshift(p)
      store()
      shelf()
    }
    $('#keep').textContent = 'Saved ✓'
  }
  $('#new').onclick = () => {
    const s = unpack(pack(startScore()))
    s.tracks = keys.map(() => [])
    s.title = 'Untitled'
    loadTape(s)
  }
  for (const p of library) {
    const s = unpack(p)
    const row = document.createElement('div')
    row.className = 'row'
    row.innerHTML =
      '<button class="file"></button><button aria-label="Remove saved tape">' + icon('trash') + '</button>'
    const [open, remove] = row.querySelectorAll('button')
    open.textContent = s.title + ' · ' + s.bpm + ' BPM'
    open.onclick = () => loadTape(s)
    remove.onclick = () => {
      remove.textContent = 'Delete?'
      remove.onclick = () => {
        library = library.filter((v) => v !== p)
        store()
        shelf()
      }
    }
    body.append(row)
  }
  const original = document.createElement('button')
  original.textContent = 'Restore the original quartet'
  original.onclick = () => loadTape(startScore())
  body.append(original)
}
$('#library').onclick = shelf
$('#share').onclick = () => {
  if (original) {
    original = false
    player.pause()
    ui()
  }
  let nextVoice = relay ? (relay.voice + 1) % 4 : active
  const missing = score.tracks.findIndex((tr) => !tr.length)
  if (missing >= 0) nextVoice = missing
  const originalLink = social && tapeID() && relay && pack(relay.score) === pack(score)
  if (originalLink && relay) nextVoice = relay.voice
  const token = () => invite(score, relay?.round ?? 0, nextVoice)
  const built = !document.querySelector('script[src*="src/main"]')
  modal(
    'Pass the tape',
    '<p>' +
      (social
        ? originalLink
          ? 'Pass along this recording, or change a part to post your own remix.'
          : 'Choose who sings next. Post publicly or send an unlisted link.'
        : local
          ? 'Send a playable file or pass the code to another Wiggle Tape user.'
          : 'Anyone with the link can play your mix and redraw a part. Your original stays intact.') +
      '</p>' +
      '<strong>Give a friend the next part</strong><div id="choose"></div>' +
      (social
        ? '<button id="link">Copy unlisted link</button><details id="extra"><summary>Files and tape codes</summary><div>'
        : !local
          ? '<button id="link" class="black">Copy remix link</button>'
          : '') +
      (built
        ? '<button id="standalone" class="' + (local ? 'black' : '') + '">Download playable HTML</button>'
        : '') +
      '<button id="code">Copy tape code</button><input aria-label="Tape code or link" placeholder="Paste a tape code or link"><button id="import">Open as remix</button>' +
      (social ? '</div></details>' : '') +
      '<p id="error" role="status"></p>',
  )
  const select = () => {
    $('#choose').innerHTML = ''
    keys.forEach((name, i) => {
      const b = document.createElement('button')
      b.disabled = Boolean(originalLink)
      b.textContent = score.synth ? name : sounds[i]
      b.setAttribute('aria-pressed', String(i === nextVoice))
      if (i === nextVoice) b.style.background = colors[i]
      b.onclick = () => {
        nextVoice = i
        select()
      }
      $('#choose').append(b)
    })
  }
  select()
  if (enabled)
    postOption(
      score,
      () => nextVoice,
      tapeID(),
      !relay || pack(relay.score) !== pack(score),
      jam ? day : undefined,
    )
  if (built)
    $('#standalone').onclick = () => {
      const html = shell.replace('<head>', '<head><meta name="score" content="' + token() + '">')
      save(new Blob([html], { type: 'text/html' }), score.title + '.html')
    }
  const input = body.querySelector<HTMLInputElement>('input[aria-label="Tape code or link"]')!
  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text)
      $('#error').textContent = 'Copied!'
    } catch {
      if (social) body.querySelector('details')!.open = true
      input.value = text
      input.select()
      $('#error').textContent = 'Copy the selected text.'
    }
  }
  if (social || !local) $('#link').onclick = () => copy(location.origin + '/#t=' + token())
  $('#code').onclick = () => copy(token())
  $('#import').onclick = () => {
    try {
      const value = input.value.trim()
      if (
        enabled &&
        value.startsWith(location.origin + '/t/') &&
        /^\/t\/[0-9a-f]{16}$/.test(new URL(value).pathname)
      ) {
        location.assign(new URL(value).pathname)
        return
      }
      const code = value.split('#t=').at(-1)!
      readInvite(code)
      if (location.protocol !== 'file:') history.replaceState(null, '', '/#t=' + code)
      setInvite(code)
      player.pause()
      player.paused = 0
      past.length = future.length = 0
      dialog.close()
      ui()
    } catch {
      $('#error').textContent = 'Check the code and try again.'
    }
  }
}
$('#export').onclick = () => {
  if (original) {
    original = false
    player.pause()
    ui()
  }
  modal(
    'Export your mix',
    '<p>Two loops of animation with sound, or one seamless audio loop.</p><button id="video" class="black">Save video · 1440 × 810</button><button id="wav">Save audio · WAV</button><progress hidden></progress><p id="status" role="status"></p>',
  )
  const compare =
    relay &&
    pack(relay.score) !== pack(score) &&
    relay.score.tracks.some((t, i) => t.length && !relay!.score.muted[i])
      ? relay
      : null
  if (compare) {
    const different = keys
      .map((_, i) => i)
      .filter((i) => JSON.stringify(compare.score.tracks[i]) !== JSON.stringify(score.tracks[i]))
    if (different.length === 1) {
      $('#video').insertAdjacentHTML('afterend', '<button id="duet">Save original + remix video</button>')
      $('#duet').onclick = () => startExport({ score: compare.score, voice: different[0] })
    }
  }
  $('#wav').onclick = () => wav(score)
  $('#video').onclick = () => startExport()
  async function startExport(duet?: { score: Score; voice: number }) {
    const stop = new AbortController(),
      bar = body.querySelector('progress')!,
      status = $('#status'),
      video = $('#video') as HTMLButtonElement
    dialog.onclose = () => {
      stop.abort()
      dialog.onclose = null
    }
    video.disabled = true
    if ($('#duet')) ($('#duet') as HTMLButtonElement).disabled = true
    bar.hidden = false
    status.textContent = 'Rendering… Close to cancel.'
    try {
      const ext = await movie(score, (p) => (bar.value = p), stop.signal, duet)
      status.textContent = 'Saved ' + ext.toUpperCase() + ' with audio.'
    } catch (e) {
      if (!stop.signal.aborted) {
        console.error(e)
        status.textContent = 'Video encoding unavailable. Try Chrome or export WAV.'
      }
    } finally {
      bar.hidden = true
      video.disabled = false
      if ($('#duet')) ($('#duet') as HTMLButtonElement).disabled = false
    }
  }
}
$('#help').onclick = () => {
  modal(
    'How to play',
    '<p><b>1. Pick a voice.</b> Click a character or press 1–4. Use its speaker to mute just that part.</p><p><b>2. Draw a tune.</b> Tap any face to hear it. Drag a face or a strand to adjust just that section. Start on blank paper to redraw the selected voice. Move up to sing higher. Release to loop your new line with the band. Choir uses animal voices. Synth switches to the original instruments.</p><p><b>3. Make it yours.</b> Try Groove for scales, swing, harmonies and room reflections. Change the tempo, shuffle the quartet or start blank in My tapes. Undo with Ctrl / ⌘ Z.</p><p><b>4. Pass it on.</b> Save a copy in My tapes. Share your mix and challenge a friend to change just one voice.</p><p><b>5. Replay.</b> Watch your last eight drawings and bends at the song’s tempo. Save a replay video or try Daily jam for a fresh missing part each day.</p><p>For keyboard drawing, focus the canvas, press Enter, move with the arrows, then Enter again. Escape cancels.</p>',
  )
}
function incoming() {
  const hash = location.hash.startsWith('#t=') ? location.hash.slice(3) : ''
  try {
    if (hash && tapeID()) history.replaceState(null, '', '/' + location.hash)
    const from = hash || embedded
    if (new URLSearchParams(location.search).get('jam') === 'today' && !hash) dayJam()
    else if (from) {
      setInvite(from)
    } else if (localStorage.getItem(storedKey)) score = unpack(localStorage.getItem(storedKey)!)
    else {
      score.tracks[0] = []
      score.title = 'One more voice'
    }
  } catch {
    toast('Could not open the tape. Loaded the starter instead.')
  }
  try {
    const saved = JSON.parse(localStorage.getItem('wiggle.v1.shelf') || '[]')
    if (Array.isArray(saved))
      library = saved.filter((p) => {
        try {
          unpack(p)
          return true
        } catch {
          return false
        }
      })
  } catch {}
}
incoming()
ui()
new ResizeObserver(paint).observe(canvas)
window.onhashchange = () => {
  cancel()
  if (location.hash.startsWith('#t=')) {
    try {
      if (tapeID()) history.replaceState(null, '', '/' + location.hash)
      setInvite(location.hash.slice(3))
      player.pause()
      player.paused = 0
      past.length = future.length = 0
      ui()
    } catch {
      toast('Invalid tape link')
    }
  }
}
