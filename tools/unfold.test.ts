import { test } from 'node:test'
import assert from 'node:assert/strict'
import { overlap, route, shorten, type Box } from '../src/route.ts'
import { extend, stubSides, without } from '../src/unfold.ts'

const box = (x: number, y: number): Box => ({ x: x - 50, y: y - 20, width: 100, height: 40 })
const label = { width: 60, height: 20 }
const line = (id: string, from: string, to: string) => ({ id, from, to, label })
const boxes = new Map([['q', box(0, 0)], ['a', box(400, 0)], ['b', box(0, 400)]])
const lines = [line('aq', 'a', 'q'), line('bq', 'b', 'q')]
const layout = { boxes, lines: new Map(lines.map((l) => [l.id, l])), routes: route(boxes, lines).routes }
const size = { width: 100, height: 40 }
const added = ['x', 'y', 'z'].map((id) => ({ id, from: 'a', size, stub: true }))
const middle = { x: 0, y: 0 }
const links = [...added.map(({ id }) => line(`${id}a`, id, 'a')), line('xb', 'x', 'b')]

test('unfolded cards cover nothing, and folding them brings back the same picture', () => {
  const sides = stubSides(layout, ['a'], middle)
  assert.equal(sides.get('a'), 'right')
  const { layout: more, sides: everySide } = extend(layout, added, links, sides, new Map(), middle)
  assert.deepEqual([...everySide.keys()], ['a', 'x', 'y', 'z'])
  assert.deepEqual([more.boxes.size, more.routes.size], [6, 6])
  for (const [id, b] of layout.boxes) assert.deepEqual(more.boxes.get(id), b)
  for (const [id, r] of layout.routes) assert.deepEqual(more.routes.get(id), r)
  const all = [...more.boxes.values()]
  all.forEach((b, i) => all.slice(i + 1).forEach((c) => assert.equal(overlap(b, c, 0), false)))
  assert.deepEqual(without(more, new Set(['x', 'y', 'z'])), layout)
})

test('unfolded cards keep clear of open ones', () => {
  const grown = { ...boxes.get('a')!, height: 300 }
  const { layout: more } = extend(layout, added, links, new Map(), new Map([['a', grown]]), middle)
  for (const { id } of added) assert.equal(overlap(more.boxes.get(id)!, grown, 0), false)
})

test('a link ends at the edge of a card that has grown', () => {
  const whole = layout.routes.get('bq')!
  const grown = { ...boxes.get('q')!, height: 140 }
  assert.equal(Math.abs(shorten(whole, boxes.get('b')!, grown).end.y - (grown.y + grown.height)) < 1, true)
  assert.equal(shorten(whole, boxes.get('b')!, boxes.get('q')!), whole)
})
