import { test } from 'node:test'
import assert from 'node:assert/strict'
import { placeWithElk } from '../src/elk.ts'
import { placeOnRings, radial } from '../src/layout.ts'
import { overlap, type Box } from '../src/geometry.ts'
import { route, tangle } from '../src/route.ts'
import type { Joint, Neighbourhood } from '../src/store.ts'

const box = (x: number, y: number): Box => ({ x: x - 50, y: y - 20, width: 100, height: 40 })
const joint = (id: string, from: string[], to: string[], more: Partial<Joint> = {}) => ({ id, from, to, cards: [...from, ...to], layer: 1, ...more }) as Joint
const label = { width: 60, height: 20 }
const inside = (p: { x: number; y: number }, b: Box) => p.x > b.x && p.x < b.x + b.width && p.y > b.y && p.y < b.y + b.height

test('a link goes around a card in its way', () => {
  const boxes = new Map([['a', box(0, 0)], ['b', box(800, 0)], ['between', box(400, 0)]])
  const lines = [{ id: 'l', from: 'a', to: 'b', label }]
  assert.equal(tangle(boxes, lines) > 0, true)
  const { start, control, end } = route(boxes, lines).routes.get('l')!
  for (let t = 0; t <= 1; t += 0.01) {
    const on = (k: 'x' | 'y') => (1 - t) ** 2 * start[k] + 2 * t * (1 - t) * control[k] + t ** 2 * end[k]
    assert.equal(inside({ x: on('x'), y: on('y') }, boxes.get('between')!), false)
  }
})

test('labels of links between the same cards do not cover each other', () => {
  const boxes = new Map([['a', box(0, 0)], ['b', box(500, 0)]])
  const { routes } = route(boxes, ['l', 'm'].map((id) => ({ id, from: 'a', to: 'b', label })))
  const [l, m] = [routes.get('l')!.label, routes.get('m')!.label]
  assert.equal(Math.abs(l.x - m.x) >= label.width || Math.abs(l.y - m.y) >= label.height, true)
})

for (const place of [placeWithElk, placeOnRings]) test(`every card and link is placed, and always in the same way: ${place.name}`, async () => {
  const nodes = [{ id: 'q', type: 'question' }, ...['a', 'b', 'c', 'd'].map((id) => ({ id, type: 'assertion' })), ...['e', 'f', 'g', 'h'].map((id) => ({ id, type: 'assertion' }))]
  const pairs = ['aq', 'bq', 'cq', 'dq', 'ea', 'ec', 'fb', 'fd', 'ga', 'gc', 'hb', 'hd', 'hq']
  const hood = { question: nodes[0], nodes, evidence: new Set('efgh'), joints: pairs.map((p) => joint(p, [p[0]], [p[1]])), beyond: [] } as unknown as Neighbourhood
  const run = () => radial(hood, () => ({ width: 200, height: 80 }), () => label, place)
  const { boxes, routes } = await run()
  assert.deepEqual([...boxes.keys()].sort(), nodes.map((n) => n.id).sort())
  assert.deepEqual([...routes.keys()].sort(), pairs.toSorted())
  const again = await run()
  assert.deepEqual([again.boxes, again.routes], [boxes, routes])
})

/** A question with cards that are each linked to the parent given for them. One in seven is as large as a card with a visual. */
const shaped = (count: number, parentOf: (i: number) => number) => {
  const nodes = Array.from({ length: count }, (_, i) => ({ id: `n${i}`, type: i ? 'assertion' : 'question' }))
  return { question: nodes[0], nodes, evidence: new Set(), joints: nodes.slice(1).map((n, i) => joint(`r${i}`, [n.id], [`n${parentOf(i + 1)}`])), beyond: [] } as unknown as Neighbourhood
}
const shapes = {
  'a star': shaped(80, () => 0), 'a chain': shaped(12, (i) => i - 1), 'one claim with much evidence': shaped(55, (i) => (i < 5 ? 0 : 1)),
  'three rings': shaped(120, (i) => (i < 8 ? 0 : i < 40 ? 1 + (i % 7) : 8 + (i % 32))), 'a question alone': shaped(1, () => 0),
}
const sizeOf = (id: string) => (Number(id.slice(1)) % 7 === 5 ? { width: 380, height: 450 } : { width: 260, height: 90 })
for (const [name, hood] of Object.entries(shapes)) {
  test(`no card covers another: ${name}`, async () => {
    const boxes = [...(await radial(hood, sizeOf, () => label, placeOnRings)).boxes.values()]
    assert.equal(boxes.length, hood.nodes.length)
    boxes.forEach((b, i) => boxes.slice(i + 1).forEach((c) => assert.equal(overlap(b, c, 0), false)))
  })
  test(`ELK places every card: ${name}`, async () => assert.equal((await radial(hood, sizeOf, () => label, placeWithElk)).boxes.size, hood.nodes.length))
}

test('plates get a place of their own that covers no card, with a leg to each member and to the plate they judge', async () => {
  const hood = shaped(20, (i) => (i < 5 ? 0 : 1 + (i % 4)))
  hood.joints.push(joint('three', ['n1', 'n2', 'n3'], []), joint('both', ['n5', 'n6'], ['n1']),
    joint('above', ['n7'], [], { onto: 'both', cards: ['n7', 'n5', 'n6', 'n1'], layer: 2 }), joint('on a line', ['n8'], [], { onto: 'r3', cards: ['n8', 'n4', 'n0'], layer: 2 }))
  const { boxes, routes } = await radial(hood, sizeOf, () => label, placeOnRings)
  for (const plate of ['three', 'both', 'above', 'on a line']) for (const n of hood.nodes) assert.equal(overlap(boxes.get(plate)!, boxes.get(n.id)!, 0), false)
  for (const leg of ['three to n1', 'three to n2', 'three to n3', 'both to n5', 'both to n1', 'above to n7', 'above to both', 'on a line to r3']) assert.ok(routes.has(leg), leg)
})
