import { tree } from './tree.ts'
import { pack, unpack, type Score } from './score.ts'
import { Player } from './sound.ts'
import { icon } from './icons.ts'

export type Entry = {
  id: string
  root: string
  parent: string | null
  voice: number
  depth: number
  author: string
  song: string
  mine?: boolean
}
const $ = (q: string) => document.querySelector<HTMLElement>(q)!
export const enabled = document.querySelector('meta[name=wall]') !== null && location.protocol !== 'file:'
export const tapeID = () => (enabled ? location.pathname.match(/^\/t\/([0-9a-f]{16})$/)?.[1] : undefined)
const audition = new Player()
let generation = 0
export function clearAudition() {
  audition.pause()
  audition.paused = 0
  generation++
  $('dialog').classList.remove('wide')
}
async function api(path: string, opts?: RequestInit) {
  const r = await fetch('/api/tapes' + path, opts)
  if (!r.ok) throw Error(r.status === 429 ? 'Too many changes. Try again in a minute.' : 'Request failed')
  return r.json()
}

export async function wall(show: (title: string, markup: string) => void, branch?: string) {
  show(
    branch ? 'Remix tree' : 'Tape wall',
    '<p id="intro"></p><section id="collection" aria-live="polite">Loading tapes…</section>',
  )
  $('dialog').classList.add('wide')
  const view = $('#collection')
  const id = generation
  try {
    const root = branch ? (await api('/' + branch)).root : null
    const rows: Entry[] = await api(root ? '?root=' + root : '')
    if (id !== generation) return
    $('#intro').textContent = root
      ? 'Follow a branch or start again from any version.'
      : 'Play a tape, pick a part and make it yours. Saved on this computer.'
    if (root && rows.length) {
      $('#intro').textContent = 'Tap a version to hear it, or play its path from the first recording.'
      tree(view, rows, branch!, audition, () => wall(show))
      return
    }
    view.className = 'grid'
    view.replaceChildren()
    if (!rows.length) view.textContent = 'No tapes yet. Add one from Share.'
    let playing: HTMLButtonElement | undefined
    for (const row of rows) {
      const s = unpack(row.song)
      const card = document.createElement('article')
      card.className = 'tape'
      card.innerHTML =
        '<img width="240" height="126" alt=""><div class="details"><strong></strong><span></span></div><div class="buttons"><button class="listen"></button><a>Remix</a></div>'
      const img = card.querySelector('img')!
      img.src = '/cover/' + row.id + '.png'
      img.loading = 'lazy'
      card.querySelector('strong')!.textContent = s.title
      const ancestor = root && row.parent ? rows.find((t) => t.id === row.parent) : undefined
      card.querySelector('span')!.textContent =
        row.author + ' · Round ' + row.depth + (ancestor ? ' · from ' + ancestor.author : '')
      const play = card.querySelector('button')!
      const set = (b: HTMLButtonElement, on: boolean) => {
        b.innerHTML = icon(on ? 'pause' : 'play')
        b.setAttribute('aria-label', (on ? 'Pause ' : 'Play ') + b.dataset.name)
      }
      play.dataset.name = s.title
      set(play, false)
      play.onclick = () => {
        if (playing) set(playing, false)
        audition.pause()
        audition.paused = 0
        if (playing === play) {
          playing = undefined
          return
        }
        audition.play(s)
        playing = play
        set(play, true)
      }
      const link = card.querySelector('a')!
      link.href = '/t/' + row.id
      if (!root) {
        const tree = document.createElement('button')
        tree.textContent = 'Tree'
        tree.onclick = () => wall(show, row.id)
        card.querySelector('.buttons')!.append(tree)
      }
      const manage = document.createElement('button')
      manage.className = 'manage'
      manage.textContent = '•••'
      manage.setAttribute('aria-label', 'Manage ' + s.title)
      manage.onclick = () => {
        const mine = row.mine
        show(
          mine ? 'Remove this tape?' : 'Flag this tape?',
          '<p id="manageTitle"></p><p>' +
            (mine
              ? 'This removes the recording from the local wall. Other remixes stay playable.'
              : 'Hide it from this browser’s wall and record a flag on this computer. The report stays on this computer.') +
            '</p><button id="confirm" class="black">' +
            (mine ? 'Remove my recording' : 'Flag and hide') +
            '</button><button id="cancel">Back to wall</button>',
        )
        $('#manageTitle').textContent = s.title
        $('#cancel').onclick = () => wall(show)
        $('#confirm').onclick = async () => {
          try {
            await api('/' + row.id + '/' + (mine ? 'remove' : 'flag'), {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: '{}',
            })
            if (mine) wall(show)
            else {
              show(
                'Hidden from the wall',
                '<button id="restoreFlag">Undo</button><button id="return">Back to wall</button>',
              )
              $('#restoreFlag').onclick = async () => {
                try {
                  await api('/' + row.id + '/restore', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: '{}',
                  })
                  wall(show)
                } catch {
                  $('#restoreFlag').textContent = 'Could not undo. Try again.'
                }
              }
              $('#return').onclick = () => wall(show)
            }
          } catch {
            $('#manageTitle').textContent = 'Could not update this tape. Try again in a minute.'
          }
        }
      }
      card.querySelector('.details')!.append(manage)
      view.append(card)
    }
  } catch {
    view.textContent = 'Could not open the wall. Check the local server and try again.'
  }
}

export function postOption(s: Score, voice: () => number, parent: string | undefined, changed: boolean) {
  const block = document.createElement('section')
  block.id = 'post'
  block.innerHTML =
    '<input placeholder="Your name (optional)" maxlength="32" aria-label="Creator name"><button id="publish"></button><p role="status"></p>'
  $('#choose').after(block)
  const b = block.querySelector('button')!,
    msg = block.querySelector('p')!
  b.textContent = parent ? 'Add remix to local wall' : 'Add to local wall'
  if ((parent && !changed) || !s.tracks.some((t, i) => t.length && !s.muted[i])) {
    b.disabled = true
    msg.textContent =
      parent && !changed ? 'Change the song before adding your remix.' : 'Add an audible part first.'
  }
  b.onclick = async () => {
    b.disabled = true
    try {
      const row: Entry = await api('', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          parent,
          voice: voice(),
          author: block.querySelector('input')!.value,
          song: pack(s),
        }),
      })
      block.innerHTML =
        '<strong>Saved on this computer</strong><input readonly aria-label="Local tape link"><div class="row"><a>Open tape ↗</a><a download="Wiggle-Tape.png">Save cover ↓</a></div>'
      const url = location.origin + '/t/' + row.id
      block.querySelector('input')!.value = url
      block.querySelector('input')!.onclick = () => block.querySelector('input')!.select()
      const [link, poster] = block.querySelectorAll('a')
      link.href = url
      poster.href = '/cover/' + row.id + '.png'
    } catch (err) {
      b.disabled = false
      msg.textContent =
        err instanceof Error && err.message.startsWith('Too many')
          ? err.message
          : 'Could not save this version. Check the local server.'
    }
  }
}
