// Local anonymous remix wall. Start with npm start after building the client.
import { createServer } from 'node:http'
import { randomUUID } from 'node:crypto'
import { readFileSync, mkdirSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { createCanvas, Path2D, GlobalFonts } from '@napi-rs/canvas'
import { art } from './src/art.ts'
import { startScore, pack, unpack, invite, ink, paper, colors } from './src/score.ts'

globalThis.Path2D = Path2D
const port = Number(process.env.PORT || 5173)
const base = 'http://127.0.0.1:' + port
const folder = process.env.TAPE_DIR || '.tapes'
mkdirSync(folder, { recursive: true })
const db = new DatabaseSync(folder + '/wall.sqlite')
db.exec(`CREATE TABLE IF NOT EXISTS tapes (
 id TEXT PRIMARY KEY, parent TEXT, root TEXT, depth INTEGER, voice INTEGER,
 author TEXT, song TEXT, cover BLOB
); CREATE INDEX IF NOT EXISTS lineage ON tapes(root);`)
db.exec(`CREATE TABLE IF NOT EXISTS creators (tape TEXT PRIMARY KEY, visitor TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS flags(tape TEXT, visitor TEXT, PRIMARY KEY(tape,visitor));
CREATE TABLE IF NOT EXISTS wall_meta(k TEXT PRIMARY KEY);`)
const owner = db.prepare('SELECT visitor FROM creators WHERE tape=?')
const flag = db.prepare('INSERT OR IGNORE INTO flags(tape,visitor) VALUES(?,?)')
const hidden = db.prepare('SELECT tape FROM flags WHERE visitor=?')
const throttles = new Map()
function allowed(visitor) {
  const now = Date.now()
  for (const [id, times] of throttles) if (times.at(-1) < now - 60000) throttles.delete(id)
  const recent = (throttles.get(visitor) || []).filter((t) => t > now - 60000)
  if (recent.length >= 12) return false
  throttles.set(visitor, [...recent, now])
  return true
}
const columns = 'id,parent,root,depth,voice,author,song'
const one = db.prepare('SELECT ' + columns + ' FROM tapes WHERE id=?')
const list = db.prepare('SELECT ' + columns + ' FROM tapes ORDER BY rowid DESC LIMIT 60')
const family = db.prepare('SELECT ' + columns + ' FROM tapes WHERE root=? ORDER BY rowid LIMIT 250')
const insert = db.prepare('INSERT INTO tapes VALUES(?,?,?,?,?,?,?,?)')
const image = db.prepare('SELECT cover FROM tapes WHERE id=?')
const shell = readFileSync('dist/index.html', 'utf8')
GlobalFonts.registerFromPath(
  'node_modules/@fontsource-variable/fredoka/files/fredoka-latin-wght-normal.woff2',
  'Fredoka',
)
function cover(s, voice) {
  const canvas = createCanvas(1200, 630),
    c = canvas.getContext('2d')
  c.fillStyle = paper
  c.fillRect(0, 0, 1200, 630)
  c.save()
  c.translate(0, 90)
  art(c, 1200, 480, s, 0, false)
  c.restore()
  c.fillStyle = ink
  c.font = 'bold 48px Fredoka, sans-serif'
  c.fillText(s.title, 40, 63, 810)
  c.font = 'bold 34px Fredoka, sans-serif'
  c.textAlign = 'right'
  c.fillText('Wiggle Tape', 1160, 57)
  c.fillRect(0, 88, 1200, 3)
  c.fillStyle = colors[voice]
  c.fillRect(0, 570, 1200, 60)
  c.fillStyle = ink
  c.textAlign = 'center'
  c.font = 'bold 27px Fredoka, sans-serif'
  c.fillText('Your turn! Redraw the ' + ['cat', 'frog', 'bunny', 'chick'][voice] + ' part.', 600, 609)
  return canvas.toBuffer('image/png')
}
function add(s, voice, author, parent = null) {
  const id = randomUUID().replaceAll('-', '').slice(0, 16)
  insert.run(
    id,
    parent?.id ?? null,
    parent?.root ?? id,
    (parent?.depth ?? 0) + 1,
    voice,
    author,
    pack(s),
    cover(s, voice),
  )
  return one.get(id)
}
if (!list.get()) {
  for (const [n, title, voice, bpm] of [
    [0, 'A little moonlight', 2, 86],
    [1, 'Jelly bounce', 1, 119],
    [2, 'One more voice', 0, 102],
  ]) {
    const s = startScore()
    Object.assign(s, {
      title,
      bpm,
      scale: n === 0 ? 2 : 1,
      groove: n === 2 ? 0 : n + 1,
      harmony: n === 0,
      room: true,
      synth: n === 1,
    })
    s.tracks[voice] = []
    add(s, voice, 'Wiggle Tape · Starter')
  }
}
// Playable examples, clearly credited as studio demos, not user activity.
if (!db.prepare("SELECT k FROM wall_meta WHERE k='quartet'").get()) {
  db.exec('BEGIN')
  try {
    const song = {
      ...startScore(),
      title: 'First meow',
      tracks: startScore().tracks.map((tr, i) => (i === 0 ? tr : [])),
    }
    const root = add(song, 1, 'Studio demo')
    const bass = add(
      { ...song, title: 'Frog duet', tracks: startScore().tracks.map((tr, i) => (i < 2 ? tr : [])) },
      2,
      'Studio demo',
      root,
    )
    add(
      { ...startScore(), title: 'Moon chorus', scale: 2, room: true, groove: 1, bpm: 92 },
      0,
      'Studio demo',
      bass,
    )
    add({ ...startScore(), title: 'Sunny chorus', scale: 1, harmony: true, bpm: 118 }, 3, 'Studio demo', bass)
    add(
      {
        ...song,
        title: 'Meow & beats',
        tracks: startScore().tracks.map((tr, i) => (i === 0 || i === 3 ? tr : [])),
        groove: 2,
      },
      1,
      'Studio demo',
      root,
    )
    db.exec("INSERT INTO wall_meta VALUES('quartet');COMMIT")
  } catch (err) {
    db.exec('ROLLBACK')
    throw err
  }
}
const esc = (s) =>
  s.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
function page(tape) {
  let head = '<meta name="wall" content="local">'
  if (tape) {
    const score = unpack(tape.song)
    const title = esc(score.title) + ' · Wiggle Tape'
    head +=
      '<meta name="tape-id" content="' +
      tape.id +
      '"><meta name="score" content="' +
      invite(score, tape.depth - 1, tape.voice) +
      '">'
    head +=
      '<meta property="og:title" content="' +
      title +
      '"><meta property="og:description" content="One line is yours. Draw it and pass the song on."><meta name="twitter:card" content="summary_large_image"><meta property="og:image" content="' +
      base +
      '/cover/' +
      tape.id +
      '.png">'
    return shell
      .replace('<head>', () => '<head>' + head)
      .replace(/<title>.*?<\/title>/, () => '<title>' + title + '</title>')
  }
  return shell.replace('<head>', '<head>' + head)
}
const server = createServer(async (req, res) => {
  const send = (value, type = 'application/json', status = 200) => {
    res.writeHead(status, {
      'Content-Type': type,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    })
    res.end(type === 'application/json' ? JSON.stringify(value) : value)
  }
  const fail = (status = 400) =>
    send({ error: status === 404 ? 'Tape not found' : 'Invalid request' }, 'application/json', status)
  try {
    if (!['127.0.0.1:' + port, 'localhost:' + port].includes(req.headers.host)) return fail(403)
    const { pathname, searchParams } = new URL(req.url, base)
    const cookie = req.headers.cookie?.match(/(?:^|; *)wiggle=([0-9a-f-]{36})(?:;|$)/)?.[1]
    const visitor = cookie || randomUUID()
    if (!cookie)
      res.setHeader(
        'Set-Cookie',
        'wiggle=' + visitor + '; Path=/; SameSite=Strict; HttpOnly; Max-Age=31536000',
      )
    const decorate = (rows) => {
      const blocked = new Set(hidden.all(visitor).map((f) => f.tape))
      return rows
        .filter((row) => !blocked.has(row.id))
        .map((row) => ({ ...row, mine: owner.get(row.id)?.visitor === visitor }))
    }
    if (req.method === 'GET' || req.method === 'HEAD') {
      if (pathname === '/') return send(page(), 'text/html; charset=utf-8')
      if (pathname === '/api/tapes') {
        const root = searchParams.get('root')
        return send(decorate(root ? family.all(root) : list.all()))
      }
      const view = pathname.match(/^\/(t|api\/tapes)\/([a-f0-9]{16})$/)
      if (view) {
        const row = one.get(view[2])
        if (!row) return fail(404)
        return view[1] === 't' ? send(page(row), 'text/html; charset=utf-8') : send(row)
      }
      const png = pathname.match(/^\/cover\/([a-f0-9]{16})\.png$/)
      if (png) {
        const data = image.get(png[1])
        return data ? send(data.cover, 'image/png') : fail(404)
      }
      return fail(404)
    }
    const target = pathname.match(/^\/api\/tapes\/([a-f0-9]{16})\/(remove|flag|restore)$/)
    if (req.method !== 'POST' || (pathname !== '/api/tapes' && !target)) return fail(405)
    if (
      req.headers.origin !== 'http://' + req.headers.host ||
      req.headers['content-type'] !== 'application/json'
    )
      return fail(403)
    if (!allowed(visitor)) return fail(429)
    if (target) {
      const [, id, action] = target
      if (!one.get(id)) return fail(404)
      if (action === 'flag') flag.run(id, visitor)
      else if (action === 'restore')
        db.prepare('DELETE FROM flags WHERE visitor=? AND tape=?').run(visitor, id)
      else {
        if (owner.get(id)?.visitor !== visitor) return fail(403)
        db.exec('BEGIN')
        try {
          for (const [table, col] of [
            ['creators', 'tape'],
            ['flags', 'tape'],
            ['tapes', 'id'],
          ])
            db.prepare('DELETE FROM ' + table + ' WHERE ' + col + '=?').run(id)
          db.exec('COMMIT')
        } catch (err) {
          db.exec('ROLLBACK')
          throw err
        }
      }
      return send({ ok: true })
    }
    let body = ''
    req.setEncoding('utf8')
    for await (const chunk of req) {
      body += chunk
      if (body.length > 2048) return fail(413)
    }
    const { song, voice, author, parent } = JSON.parse(body)
    if (
      typeof song !== 'string' ||
      typeof author !== 'string' ||
      author.length > 32 ||
      !Number.isInteger(voice) ||
      voice < 0 ||
      voice > 3
    )
      return fail()
    const s = unpack(song)
    if (!s.title.trim() || pack(s) !== song || !s.tracks.some((tr, i) => tr.length && !s.muted[i]))
      return fail()
    const prev = parent ? one.get(parent) : null
    if (parent && (!prev || prev.depth >= 100 || prev.song === song)) return fail()
    if (prev && family.all(prev.root).length >= 250) return fail(409)
    const row = add(s, voice, author.trim() || 'Anonymous', prev)
    db.prepare('INSERT INTO creators VALUES(?,?)').run(row.id, visitor)
    return send(row)
  } catch {
    return fail()
  }
})
server.listen(port, '127.0.0.1', () => console.log('Wiggle Tape ready at ' + base))
