import { makeFilm } from './replay.ts'
import { rate } from './sound.ts'
import { movie } from './export.ts'
import type { Score } from './score.ts'

let context: AudioContext | undefined
export function preview(song: Score, dialog: HTMLDialogElement, show: (t: string, markup: string) => void) {
  const ctx = (context ??= new AudioContext())
  void ctx.resume()
  const film = makeFilm(song)
  show(
    film.recorded ? 'Your drawing replay' : 'Voice by voice',
    '<canvas id="screen" width="1152" height="648"></canvas><div class="previewControls"><button id="run"></button><input type="range" aria-label="Playback position" min="0" step=".01" value="0"><output></output></div><p id="note"></p><button id="clip" class="black">Save replay video</button><progress hidden></progress>',
  )
  dialog.classList.add('cinema')
  const canvas = dialog.querySelector('canvas')!,
    c = canvas.getContext('2d')!,
    seek = dialog.querySelector('input')!,
    run = dialog.querySelector<HTMLButtonElement>('#run')!,
    stamp = dialog.querySelector('output')!,
    save = dialog.querySelector<HTMLButtonElement>('#clip')!,
    note = dialog.querySelector('#note')!,
    bar = dialog.querySelector('progress')!
  note.textContent = film.recorded
    ? film.count === 1
      ? 'One edit, played to the beat.'
      : 'Last ' + film.count + ' edits, played to the beat.'
    : 'No recorded strokes for this tape. Watch the parts come together.'
  const audio = ctx.createBuffer(1, film.pcm.length, rate)
  audio.getChannelData(0).set(film.pcm)
  let pos = 0,
    start = 0,
    source: AudioBufferSourceNode | undefined,
    frame = 0
  seek.max = String(film.duration)
  const render = () => {
    cancelAnimationFrame(frame)
    if (source) pos = Math.min(film.duration, ctx.currentTime - start)
    film.draw(c, pos)
    seek.value = String(pos)
    stamp.textContent = pos.toFixed(1) + ' / ' + film.duration.toFixed(1) + 's'
    run.textContent = source ? 'Pause' : pos >= film.duration - 0.01 ? 'Replay' : 'Play'
    if (source) frame = requestAnimationFrame(render)
  }
  function stop() {
    if (source) {
      pos = Math.min(film.duration, ctx.currentTime - start)
      source.onended = null
      source.stop()
      source = undefined
    }
    cancelAnimationFrame(frame)
  }
  function play() {
    if (pos >= film.duration - 0.01) pos = 0
    source = ctx.createBufferSource()
    source.buffer = audio
    source.connect(ctx.destination)
    source.onended = () => {
      pos = film.duration
      source = undefined
      render()
    }
    start = ctx.currentTime - pos
    source.start(ctx.currentTime, pos)
    render()
  }
  run.onclick = () => {
    if (source) {
      stop()
      render()
    } else play()
  }
  seek.oninput = () => {
    const resume = !!source
    stop()
    pos = +seek.value
    if (resume && pos < film.duration - 0.01) play()
    else render()
  }
  const controller = new AbortController()
  dialog.addEventListener(
    'close',
    () => {
      controller.abort()
      stop()
      dialog.classList.remove('cinema')
    },
    { once: true },
  )
  save.onclick = async () => {
    save.disabled = true
    bar.hidden = false
    note.textContent = 'Rendering… Close to cancel.'
    try {
      const ext = await movie(song, (n) => (bar.value = n), controller.signal, undefined, film)
      note.textContent = 'Saved ' + ext.toUpperCase() + ' with audio.'
    } catch {
      note.textContent = 'This browser could not encode the video. Try Chrome.'
    } finally {
      save.disabled = false
      bar.hidden = true
    }
  }
  play()
}
