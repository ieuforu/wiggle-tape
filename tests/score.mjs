import { test } from 'node:test'
import assert from 'node:assert/strict'
import { pack, unpack, startScore, resample, randomScore } from '../src/score.ts'
import { render, rate } from '../src/sound.ts'
test('links preserve scores, Unicode, muted and empty lanes', () => {
  const s = startScore()
  s.title = '小猫 🐈'
  s.tracks[2] = []
  s.muted[1] = true
  const p = pack(s),
    d = unpack(p)
  assert.equal(pack(d), p)
  assert.deepEqual(d.muted, s.muted)
  assert.equal(d.title, s.title)
  assert.deepEqual(d.tracks[2], [])
  assert.throws(() => unpack(p.slice(0, -5)))
  assert.throws(() => unpack(p + 'AA'))
  assert.throws(() => unpack('???'))
})
test('all songs are bounded repeatable loops', () => {
  for (const s of [startScore(), randomScore()]) {
    const pcm = render(s)
    assert.deepEqual(pcm, render(s))
    assert.equal(pcm.length, Math.round((rate * 480) / s.bpm))
    assert.ok(pcm.every((n) => Math.abs(n) <= 1) && pcm.some((n) => Math.abs(n) > 0.2))
    s.muted.fill(true)
    assert.ok(render(s).every((n) => n === 0))
  }
})
test('resampling handles dots and repeated points', () => {
  const p = resample([
    [0.5, 0.5],
    [0.5, 0.5],
  ])
  assert.equal(p.length, 48)
  assert.deepEqual(p[47], [0.5, 0.5])
})
import { invite, readInvite } from '../src/score.ts'
test('remix rounds keep the next part and never grow with the number of remixes', () => {
  let score = startScore()
  for (let round = 0; round < 100; round++) {
    const text = invite(score, round, round % 4)
    assert.ok(text.length < 700)
    const next = readInvite(text)
    assert.equal(next.round, round + 1)
    assert.equal(next.voice, round % 4)
    assert.equal(pack(next.score), pack(score))
    score = next.score
  }
  assert.throws(() => readInvite('R100_9_bad'))
})

import { pitch, sing, pose, choirPart } from '../src/choir.ts'
test('all four voices respond to pitch, release their mouths and respect mute', () => {
  const s = startScore()
  for (let i = 0; i < 4; i++) {
    const low = pitch(i, 0.95),
      high = pitch(i, 0.05)
    assert.ok(low < high)
    const a = sing(i, low, 0.26, 0),
      b = sing(i, high, 0.26, 0)
    assert.ok(a.some((x) => Math.abs(x) > 0.09))
    assert.notDeepEqual(a, b)
    const mouths = Array.from({ length: 300 }, (_, k) => pose(i, k / 300, s.bpm).open)
    assert.ok(Math.max(...mouths) > 0.82 && Math.min(...mouths) === 0)
    s.muted[i] = true
    assert.ok(choirPart(s, i).every((v) => v === 0))
  }
})
test('classic and choir mixes can travel between rounds with the same drawing', () => {
  const s = startScore(),
    legacy = pack(s)
  assert.equal(pack(unpack(legacy)), legacy)
  const synth = readInvite(invite({ ...s, synth: true }, 3, 2)).score
  assert.ok(synth.synth)
  assert.deepEqual(synth.tracks, unpack(legacy).tracks)
  assert.notDeepEqual(render(synth), render(unpack(legacy)))
  for (const bpm of [60, 180]) assert.ok(render({ ...s, bpm }).every((x) => Math.abs(x) <= 1))
})
import { pull, pick } from '../src/gesture.ts'
test('head taps pick the singer, bending a strand leaves distant notes unchanged', () => {
  const s = startScore()
  const hit = pick(s, 1000, 500, [0.51, 0.19], 0)
  assert.equal(hit.head, true)
  assert.equal(hit.lane, 0)
  const a = s.tracks[0],
    b = pull(a, 21.5, [0.3, 0.35], [0.3, 0.7])
  assert.deepEqual(a.slice(0, 12), b.slice(0, 12))
  assert.deepEqual(a.slice(32), b.slice(32))
  assert.ok(b[21][1] > a[21][1])
  assert.equal(pick(s, 1000, 500, [0.5, 0.96], 0), null)
})
test('mix and timing survive remix, each control has audible effect', () => {
  for (const synth of [true, false]) {
    const s = { ...startScore(), synth }
    const base = render(s)
    for (const fx of [
      { scale: 1 },
      { groove: 2 },
      { harmony: true },
      { room: true },
      { scale: 2, groove: 1, harmony: true, room: true },
    ]) {
      const next = readInvite(invite({ ...s, ...fx }, 2, 0)).score
      assert.equal(next.synth, synth)
      for (const k of Object.keys(fx)) assert.equal(next[k], fx[k])
      const pcm = render(next)
      assert.equal(pcm.length, base.length)
      assert.notDeepEqual(pcm, render(unpack(pack(s))))
      assert.ok(pcm.every((x) => Number.isFinite(x) && Math.abs(x) <= 1))
    }
  }
})
