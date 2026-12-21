import { test } from 'node:test'
import assert from 'node:assert/strict'
import { startScore, pack, unpack } from '../src/score.ts'
import { layout } from '../src/tree.ts'
import { daily } from '../src/jam.ts'
import { historyFor, storyboard, remember, makeFilm } from '../src/replay.ts'

test('daily starter is stable for one date and rotates the missing part', () => {
  const seed = daily('2026-12-21')
  assert.deepEqual(seed, daily('2026-12-21'))
  assert.notEqual(seed.lane, daily('2026-12-22').lane)
  assert.equal(seed.score.tracks[seed.lane].length, 0)
  assert.equal(seed.score.tracks.filter((t) => t.length).length, 3)
})
test('replay follows committed edits through an undo branch and remains bounded', () => {
  let prev = startScore()
  const initial = pack(prev)
  assert.equal(storyboard(prev, []).length, 4)
  for (let j = 0; j < 12; j++) {
    let current = unpack(pack(prev))
    current.tracks[1][0] = [0.22, (j + 1) / 14]
    remember(prev, current, { lane: 1, at: 0 })
    prev = current
  }
  assert.equal(historyFor(prev).length, 8)
  assert.equal(historyFor(unpack(initial)).length, 0)
  const film = makeFilm(prev)
  assert.ok(film.recorded && film.count === 8 && film.duration > 10)
  assert.ok(film.pcm.every((n) => Number.isFinite(n) && Math.abs(n) <= 1))
  const fork = unpack(initial)
  fork.tracks[0][0] = [0.26, 0.78]
  remember(unpack(initial), fork, { lane: 0 })
  assert.equal(historyFor(fork).length, 1)
})
test('sibling branches separate and orphaned remixes remain visible', () => {
  const items = [
    ['a', null],
    ['b', 'a'],
    ['c', 'a'],
    ['d', 'b'],
    ['e', 'removed'],
  ].map(([id, parent]) => ({ id, parent }))
  const { nodes } = layout(items)
  assert.ok(nodes.get('a').x < nodes.get('b').x)
  assert.equal(nodes.get('b').x, nodes.get('c').x)
  assert.equal(new Set([...nodes.values()].map((p) => p.x + ':' + p.y)).size, items.length)
})
