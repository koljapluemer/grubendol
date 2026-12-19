import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Assertion, Hyperedge, Kind } from '../src/model.ts'
import { graphOf, marginals, cliquesOf, weigh, type Weighable } from '../src/weigh.ts'

type Rule = [kind: Kind, from: string, to?: string, ratings?: number[], id?: string]
/** Assertions are single letters, and capitals name a source. Rules have the ids given to them, or else numbers. */
const world = (assertions: string, ...rules: Rule[]): Weighable => {
  const given = new Map(rules.map(([, , , ratings = [0.8], id], i) => [id ?? String(i), ratings]))
  return {
    assertions: [...assertions].map((id): Assertion => ({ type: 'assertion', id, text: /[A-Z]/.test(id) ? '~ x [[source]]' : '~ x' })),
    hyperedges: rules.map(([kind, from, to, , id], i): Hyperedge => ({ type: 'hyperedge', id: id ?? String(i), kind, from: [...from], ...(to && { to }) })),
    ratings: (h) => given.get(h.id)!,
  }
}
const middle = ({ low, high }: { low: number; high: number }) => (low + high) / 2
const width = ({ low, high }: { low: number; high: number }) => high - low

test('the result is the same as trying every combination of true and false', () => {
  const worlds = [
    world('ABcd', ['implies', 'AB', 'c'], ['contradicts', 'd', 'c'], ['at-most-one', 'Bcd']),
    world('Abcde', ['contradicts', 'b', 'A'], ['implies', 'A', 'c', [0.6], 'rule'], ['contradicts', 'd', 'rule', [], 'doubt'], ['implies', 'e', 'doubt'], ['at-least-one', 'cde']),
    world('abcdef', ['implies', 'a', 'b'], ['implies', 'b', 'c'], ['implies', 'c', 'a'], ['contradicts', 'ad', 'e'], ['at-most-one', 'ef'], ['at-least-one', 'af']),
  ]
  for (const w of worlds) for (const draw of [0, 7]) {
    const { ids, factors } = graphOf(w)
    const tables = factors.map((f) => f.table([draw]))
    const yes = ids.map(() => 0)
    let all = 0
    for (let i = 0; i < 2 ** ids.length; i++) {
      const p = factors.reduce((product, { vars }, f) => product * tables[f][vars.reduce((sum, v, bit) => sum + (((i >> v) & 1) << bit), 0)], 1)
      all += p
      ids.forEach((_, v) => { if ((i >> v) & 1) yes[v] += p })
    }
    marginals(cliquesOf(ids.length, factors)!, [draw], ids.length).forEach((p, v) => assert.ok(Math.abs(p - yes[v] / all) < 1e-9, `${ids[v]}: ${p} instead of ${yes[v] / all}`))
  }
})

test('little is known about an assertion that nothing is linked to, but more if it names a source', () => {
  const found = weigh(world('aB'))
  assert.ok(width(found.get('a')!) > 0.5)
  assert.ok(found.get('B')!.low > 0.5)
})

test('what speaks for an assertion makes it likelier, and what speaks against it less likely', () => {
  const found = weigh(world('Abcd', ['implies', 'A', 'b'], ['contradicts', 'A', 'c']))
  assert.ok(middle(found.get('b')!) > middle(found.get('d')!) + 0.1)
  assert.ok(middle(found.get('c')!) < middle(found.get('d')!) - 0.1)
})

test('an assertion that requires something false is unlikely itself', () => {
  const found = weigh(world('Abcd', ['contradicts', 'A', 'b', [0.95]], ['implies', 'c', 'b', [0.95]]))
  assert.ok(middle(found.get('c')!) < middle(found.get('d')!) - 0.1)
})

test('assertions that nothing backs do not move what they speak for', () => {
  const ten = 'abcdefghij'
  const [none, all] = [weigh(world('z')), weigh(world(`${ten}z`, ...[...ten].map((c): Rule => ['implies', c, 'z', [0.5]])))]
  assert.ok(Math.abs(middle(all.get('z')!) - middle(none.get('z')!)) < 0.06)
})

test('people who disagree about a rule make the range wider', () => {
  const given = (ratings: number[]) => width(weigh(world('Ab', ['implies', 'A', 'b', ratings])).get('b')!)
  assert.ok(given([0.95, 0.95, 0.95, 0.95]) < given([0.95, 0.95, 0, 0]))
})

test('a rule that nobody has rated can mean anything from nothing to much', () => {
  const given = (ratings: number[]) => weigh(world('Ab', ['implies', 'A', 'b', ratings], ['contradicts', 'A', '0', [0]])).get('0')!
  assert.ok(width(given([])) > width(given([0.5])))
})

test('doubting a rule takes away what it did', () => {
  const rule: Rule = ['contradicts', 'A', 'b', [0.9], 'rule']
  const [before, after] = [weigh(world('AbC', rule)), weigh(world('AbC', rule, ['contradicts', 'C', 'rule', [0.95]]))]
  assert.ok(middle(after.get('b')!) > middle(before.get('b')!) + 0.05)
})

test('the same records always give the same ranges, and records elsewhere do not change them', () => {
  const rule: Rule = ['implies', 'A', 'b', [0.5], 'y']
  const found = weigh(world('Ab', rule))
  assert.deepEqual(weigh(world('Ab', rule)), found)
  const more = weigh(world('AbCd', rule, ['implies', 'C', 'd', [0.9], 'z']))
  for (const [id, range] of found) assert.deepEqual(more.get(id), range)
})

test('what hangs together too much is left out, and the rest is not', () => {
  const tangled = 'abcdefghijklmnopqrst'
  assert.deepEqual([...weigh(world(`${tangled}z`, ['at-most-one', tangled])).keys()], ['z'])
})
