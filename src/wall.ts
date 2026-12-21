import { tree } from './tree.ts'
import { pack, unpack, type Score } from './score.ts'
import { Player } from './sound.ts'
import { dateKey } from './jam.ts'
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
  branches?: number
}
const $ = (q: string) => document.querySelector<HTMLElement>(q)!
export const enabled = document.querySelector('meta[name=wall]') !== null && location.protocol !== 'file:'
export const social =
  enabled && document.querySelector('meta[name=wall]')?.getAttribute('content') === 'public'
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
  if (!r.ok)
    throw Error(
      r.status === 429
        ? 'Too many changes. Try again in a minute.'
        : r.status === 409
          ? 'Already posted, unchanged, or this branch is full. Try another version.'
          : r.status === 400
            ? 'Check the tape title and name. Use a different name from Wiggle Studio.'
            : r.status === 404
              ? 'The original is no longer available. Save your mix to My tapes.'
              : 'Could not update the wall. Please try again.',
    )
  return r.json()
}

export async function wall(
  show: (title: string, markup: string) => void,
  branch?: string,
  filter = 'latest',
) {
  show(
    branch ? 'Remix tree' : social ? 'Community wall' : 'Tape wall',
    '<p id="intro"></p><section id="collection" aria-live="polite">Loading tapes…</section>',
  )
  $('dialog').classList.add('wide')
  const view = $('#collection')
  const id = generation
  if (social && !branch) {
    const tabs = document.createElement('div')
    tabs.className = 'walltabs'
    for (const [key, label] of [
      ['latest', 'Latest'],
      ['today', 'Daily jam'],
      ['mine', 'My posts'],
    ]) {
      const tab = document.createElement('button')
      tab.textContent = label
      tab.setAttribute('aria-pressed', String(filter === key))
      tab.onclick = () => wall(show, undefined, key)
      tabs.append(tab)
    }
    view.before(tabs)
  }
  try {
    const root = branch ? (await api('/' + branch)).root : null
    const rows: Entry[] = await api(
      root ? '?root=' + root : filter === 'mine' ? '?mine=1' : filter === 'today' ? '?day=' + dateKey() : '',
    )
    if (id !== generation) return
    $('#intro').textContent = root
      ? 'Follow a branch or start again from any version.'
      : !social
        ? 'Play a tape, pick a part and make it yours. Saved on this computer.'
        : filter === 'today'
          ? 'One starting tune, everyone’s take.'
          : filter === 'mine'
            ? 'Your public tapes from this browser. Open a tree to hear the other versions.'
            : 'Listen, pick a part and pass the tape on.'
    if (root && rows.length) {
      $('#intro').textContent = 'Tap a version to hear it, or play its path from the first recording.'
      tree(view, rows, branch!, audition, () => wall(show))
      return
    }
    view.className = 'grid'
    view.replaceChildren()
    if (!rows.length) {
      view.textContent =
        filter === 'mine'
          ? 'No posts yet. Choose Share → Post to public wall to add one.'
          : filter === 'today'
            ? 'No takes yet. Play today’s tune and post the first one.'
            : 'No tapes yet. Add one from Share.'
      if (filter === 'today') {
        const link = document.createElement('a')
        link.href = '/?jam=today'
        link.textContent = 'Play Daily jam ↗'
        view.append(link)
      }
    }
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
      card.querySelector('span')!.textContent = row.author + ' · Round ' + row.depth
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
        tree.textContent = row.branches ? 'Tree · ' + (row.branches + 1) : 'Tree'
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
              ? 'This removes the recording and its link. Other remixes stay playable.'
              : social
                ? 'Hide it from your wall and send a report to the site owner.'
                : 'Hide this tape from your local wall.') +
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
    view.textContent = 'Could not open the wall. Try again in a moment.'
  }
}

export function postOption(
  s: Score,
  voice: () => number,
  parent: string | undefined,
  changed: boolean,
  day?: string,
) {
  const block = document.createElement('section')
  block.id = 'post'
  block.innerHTML =
    '<input placeholder="Your name (optional)" maxlength="32" aria-label="Creator name"><button id="publish"></button><p role="status"></p>'
  $('#choose').after(block)
  const b = block.querySelector('button')!,
    msg = block.querySelector('p')!
  b.textContent = social
    ? parent
      ? 'Post public remix'
      : 'Post to public wall'
    : parent
      ? 'Add remix to local wall'
      : 'Add to local wall'
  if (social) {
    msg.textContent = 'Anyone can find and remix this tape. Manage it in Wall → My posts on this browser.'
    if (parent && !changed) {
      block.innerHTML =
        '<button class="black" id="shareOriginal">Copy public tape link</button><p role="status"></p>'
      block.querySelector('button')!.onclick = () => copyURL(block, location.origin + '/t/' + parent)
      return
    }
  }
  if ((parent && !changed) || !s.tracks.some((t, i) => t.length && !s.muted[i])) {
    b.disabled = true
    msg.textContent =
      parent && !changed ? 'Change the song before adding your remix.' : 'Add an audible part first.'
  }
  b.onclick = async () => {
    b.disabled = true
    const options = block.parentElement!.querySelectorAll<HTMLButtonElement>('#choose button')
    options.forEach((option) => {
      option.disabled = true
    })
    try {
      const row: Entry = await api('', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          parent,
          day,
          voice: voice(),
          author: block.querySelector('input')!.value,
          song: pack(s),
        }),
      })
      block.innerHTML = social
        ? '<strong>On the wall · Round ' +
          row.depth +
          '</strong><input readonly aria-label="Public tape link"><button id="copyPublic" class="black">Copy public link</button><div class="row"><a>Open tape ↗</a><a download="Wiggle-Tape.png">Save cover ↓</a></div><p role="status"></p>'
        : '<strong>Saved on this computer</strong><input readonly aria-label="Local tape link"><div class="row"><a>Open tape ↗</a><a download="Wiggle-Tape.png">Save cover ↓</a></div>'
      const url = location.origin + '/t/' + row.id
      block.querySelector('input')!.value = url
      block.querySelector('input')!.onclick = () => block.querySelector('input')!.select()
      const [link, poster] = block.querySelectorAll('a')
      link.href = url
      if (social) {
        block.querySelector('button')!.onclick = () => copyURL(block, url)
        block.querySelector('input')!.select()
      }
      poster.href = '/cover/' + row.id + '.png'
    } catch (err) {
      b.disabled = false
      options.forEach((option) => {
        option.disabled = false
      })
      msg.textContent = err instanceof Error ? err.message : 'Could not save this version. Try again.'
    }
  }
}

async function copyURL(block: HTMLElement, url: string) {
  try {
    await navigator.clipboard.writeText(url)
    block.querySelector('p')!.textContent = 'Copied! Send it to the next player.'
  } catch {
    let input = block.querySelector('input')
    if (!input) {
      input = document.createElement('input')
      input.readOnly = true
      block.append(input)
    }
    input.value = url
    input.select()
    block.querySelector('p')!.textContent = 'Copy the selected link.'
  }
}
