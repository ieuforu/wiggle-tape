import type { Entry } from './wall.ts'
import { colors, unpack } from './score.ts'
import { Player } from './sound.ts'
import { icon } from './icons.ts'
import { face } from './art.ts'

export function layout(rows: Entry[]) {
  const nodes = new Map<string, { x: number; y: number }>()
  let next = 0
  const visit = (row: Entry, level: number) => {
    const kids = rows.filter((r) => r.parent === row.id)
    const ys: number[] = kids.map((r) => visit(r, level + 1))
    const y: number = ys.length ? (ys[0] + ys.at(-1)!) / 2 : next++ * 100 + 50
    nodes.set(row.id, { x: level * 206 + 94, y })
    return y
  }
  rows.filter((row) => !rows.some((r) => r.id === row.parent)).forEach((row) => visit(row, 0))
  return {
    nodes,
    width: Math.max(...Array.from(nodes.values()).map((p) => p.x), 94) + 94,
    height: next * 100,
  }
}

export function tree(view: HTMLElement, rows: Entry[], chosen: string, player: Player, back: () => void) {
  const { nodes, width, height } = layout(rows)
  view.className = 'family'
  view.innerHTML =
    '<section class="map"><div class="network"></div></section><div class="selection"></div><div class="below"><button class="back">← All tapes</button><button id="journey">Play lineage</button></div>'
  const network = view.querySelector<HTMLElement>('.network')!,
    detail = view.querySelector<HTMLElement>('.selection')!
  network.style.width = width + 'px'
  network.style.height = height + 'px'
  const ns = 'http://www.w3.org/2000/svg',
    svg = document.createElementNS(ns, 'svg')
  svg.setAttribute('width', String(width))
  svg.setAttribute('height', String(height))
  network.append(svg)
  let selected: Entry,
    timer = 0
  const buttons = new Map<string, HTMLButtonElement>()
  const journey = view.querySelector<HTMLButtonElement>('#journey')!
  const ancestry = () => {
    const chain: Entry[] = []
    let current: Entry | undefined = selected
    while (current) {
      const parent: string | null = current.parent
      chain.unshift(current)
      current = rows.find((r) => r.id === parent)
    }
    return chain
  }
  const updateJourney = () => {
    if (journey.textContent !== 'Stop')
      journey.textContent = ancestry().length > 1 ? 'Play lineage' : 'Play from here'
  }
  const stop = () => {
    clearTimeout(timer)
    player.pause()
    player.paused = 0
    journey.textContent = 'Play lineage'
  }
  view.querySelector<HTMLButtonElement>('.back')!.onclick = () => {
    stop()
    back()
  }
  const close = () => {
    clearTimeout(timer)
  }
  view.closest('dialog')?.addEventListener('close', close, { once: true })
  function choose(row: Entry, play = false) {
    selected = row
    updateJourney()
    for (const [id, b] of buttons) b.setAttribute('aria-pressed', String(id === row.id))
    const section = view.querySelector('.map')!,
      p = nodes.get(row.id)!
    section.scrollLeft = p.x - section.clientWidth / 2
    section.scrollTop = p.y - section.clientHeight / 2
    const s = unpack(row.song)
    detail.innerHTML =
      '<img alt=""><div><strong></strong><span></span></div><button class="listen"></button><a>Remix ↗</a>'
    detail.querySelector('img')!.src = '/cover/' + row.id + '.png'
    detail.querySelector('strong')!.textContent = s.title
    detail.querySelector('span')!.textContent = row.author + ' · Round ' + row.depth
    detail.querySelector('a')!.href = '/t/' + row.id
    const b = detail.querySelector('button')!
    const show = () => {
      b.innerHTML = icon(player.playing ? 'pause' : 'play')
      b.setAttribute('aria-label', player.playing ? 'Pause' : 'Play')
    }
    b.onclick = () => {
      if (player.playing) stop()
      else player.play(s)
      show()
    }
    if (play) player.play(s)
    show()
  }
  for (const row of rows) {
    const p = nodes.get(row.id)!,
      parent = row.parent && nodes.get(row.parent)
    const s = unpack(row.song),
      previous = rows.find((r) => r.id === row.parent)
    const base = previous ? unpack(previous.song) : undefined
    const changes = s.tracks.flatMap((tr, i) =>
      JSON.stringify(tr) !== JSON.stringify(base?.tracks[i] ?? []) ? [i] : [],
    )
    const singer = changes.find((i) => i === previous?.voice) ?? changes[0] ?? row.voice
    if (parent) {
      const path = document.createElementNS(ns, 'path')
      const mx = (p.x + parent.x) / 2
      path.setAttribute(
        'd',
        `M${parent.x + 75} ${parent.y} C${mx + 10} ${parent.y} ${mx - 10} ${p.y} ${p.x - 75} ${p.y}`,
      )
      path.setAttribute('fill', 'none')
      path.setAttribute('stroke', colors[singer])
      path.setAttribute('stroke-width', '4')
      svg.append(path)
    }
    const btn = document.createElement('button')
    btn.style.left = p.x - 78 + 'px'
    btn.style.top = p.y - 34 + 'px'
    btn.style.setProperty('--accent', colors[singer])
    btn.innerHTML = '<canvas width="96" height="96"></canvas><span><small></small><strong></strong></span>'
    face(btn.querySelector('canvas')!.getContext('2d')!, singer, 48, 54, 1, -0.08)
    btn.querySelector('small')!.textContent = 'ROUND ' + row.depth
    btn.querySelector('strong')!.textContent =
      row.author === 'Wiggle Studio' || row.author === 'Studio demo' || row.author === 'Anonymous'
        ? s.title
        : row.author
    btn.title =
      s.title +
      ' · ' +
      row.author +
      ' · ' +
      (changes.length ? changes.map((i) => ['Cat', 'Frog', 'Bunny', 'Chick'][i]).join(' + ') : 'Mix change')
    btn.onclick = () => {
      stop()
      choose(row, true)
    }
    network.append(btn)
    buttons.set(row.id, btn)
  }
  choose(rows.find((r) => r.id === chosen) ?? rows[0])
  journey.onclick = () => {
    if (journey.textContent === 'Stop') {
      stop()
      choose(selected)
      return
    }
    const chain = ancestry()
    if (chain.length === 1) {
      let last = chain[0]
      while (true) {
        const child = rows.find((r) => r.parent === last.id)
        if (!child) break
        chain.push(child)
        last = child
      }
    }
    stop()
    const playNext = () => {
      if (!view.isConnected) return
      stop()
      const row = chain.shift()
      if (!row) {
        choose(selected)
        return
      }
      journey.textContent = 'Stop'
      choose(row, true)
      timer = window.setTimeout(playNext, player.duration * 1000)
    }
    playNext()
  }
}
