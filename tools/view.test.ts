import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Neighbourhood, Surroundings } from '../src/store.ts'
import { closeAll, contentsOf, fold, measure, nextFrom, toggle, unfold, viewOf, type View } from '../src/view.ts'

const card = (id: string) => ({ id, type: id === 'q' ? 'question' : 'assertion' })
const links = (...pairs: string[]) => pairs.map((p) => ({ id: p, from: [p[0]], to: [p[1]], cards: [...p], layer: 0 }))
const around = (nodes: string, ...pairs: string[]) =>
  ({ nodes: [...nodes].map(card), joints: links(...pairs), evidence: new Set(), sources: new Map(), ratings: new Map(), ranges: new Map(), history: new Map() }) as unknown as Surroundings
const hood = { ...around('qab', 'aq', 'bq'), question: card('q'), beyond: links('xa', 'ya', 'yb') } as unknown as Neighbourhood
const start = viewOf(hood)
const shown = (view: View) => [...contentsOf(view).cards.keys()].join('')
const beyond = (view: View) => [...contentsOf(view).beyond].map(([id, all]) => `${id}:${[...all].join('')}`).sort()

const xy = unfold(start, 'a', around('xy', 'xa', 'ya', 'yb', 'zx'))
const xyz = unfold(xy, 'x', around('z', 'zx'))

test('a view starts with the neighbourhood, and knows what lies beyond it', () => {
  assert.deepEqual([shown(start), beyond(start)], ['qab', ['a:xy', 'b:y']])
})

test('unfolding shows cards with their links, and what lies beyond those', () => {
  assert.deepEqual([shown(xy), beyond(xy)], ['qabxy', ['x:z']])
  assert.deepEqual(contentsOf(xy).joints.map((l) => l.id), ['aq', 'bq', 'xa', 'ya', 'yb'])
})

test('folding takes away everything unfolded from there, with its size and what was open', () => {
  const busy = toggle(toggle(toggle(measure(xyz, new Map([['a', { width: 1, height: 1 }], ['z', { width: 1, height: 1 }]])), 'z'), 'zx'), 'b')
  const folded = fold(busy, 'a')
  assert.deepEqual([shown(folded), beyond(folded)], ['qab', beyond(start)])
  assert.deepEqual([[...folded.sizes.keys()], [...folded.open]], [['a'], ['b']])
  assert.equal(shown(fold(xyz, 'x')), 'qabxy')
})

test('a card unfolded from two others at once stays with the first', () => {
  const both = unfold(unfold(start, 'b', around('y', 'ya', 'yb')), 'a', around('xy', 'xa', 'ya', 'yb'))
  assert.equal(shown(both), 'qabyx')
  assert.equal(shown(fold(both, 'a')), 'qaby')
})

test('what loads for a card that was folded away meanwhile is not shown', () => {
  assert.equal(shown(unfold(fold(xy, 'a'), 'x', around('z', 'zx'))), 'qab')
})

test('a doubt is only unfolded after what it is about, and cards that only work together come together', () => {
  const doubt = { id: 'd>xa', from: ['d'], to: [], onto: 'xa', cards: ['d', 'x', 'a'], layer: 2 }, both = { id: 'vw>a', from: ['v', 'w'], to: ['a'], cards: ['v', 'w', 'a'], layer: 1 }
  const view = viewOf({ ...hood, beyond: [doubt, ...links('xa', 'ya'), both] } as unknown as Neighbourhood)
  assert.deepEqual([1, 2, 3, 4, 9].map((count) => nextFrom(view, 'a', count).join('')), ['x', 'xy', 'xy', 'xyvw', 'xyvwd'])
  assert.deepEqual(nextFrom(view, 'b', 9), [])
})

test('cards and links open and close one by one, or all at once', () => {
  const two = toggle(toggle(start, 'a'), 'aq')
  assert.deepEqual([...two.open], ['a', 'aq'])
  assert.deepEqual([...toggle(two, 'a').open], ['aq'])
  assert.equal(closeAll(two).open.size, 0)
})

test('a hyperedge shows once all of its members do, and each of them says what is missing', () => {
  const both = { id: 'abz', from: ['a', 'b'], to: ['z'], cards: ['a', 'b', 'z'], layer: 1 }
  const view = viewOf({ ...hood, beyond: [both] } as unknown as Neighbourhood)
  assert.deepEqual([beyond(view), contentsOf(view).joints.map((j) => j.id)], [['a:z', 'b:z'], ['aq', 'bq']])
  const open = toggle(unfold(view, 'a', { ...around('z'), joints: [both] } as unknown as Surroundings), 'abz')
  assert.deepEqual([beyond(open), contentsOf(open).joints.map((j) => j.id)], [[], ['aq', 'bq', 'abz']])
  assert.equal(fold(open, 'a').open.size, 0)
})
