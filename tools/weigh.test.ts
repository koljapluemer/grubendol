import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Assertion, Hyperedge, Kind, Source } from '../src/model.ts'
import { graphOf, marginals, cliquesOf, weigh, type Weighable } from '../src/weigh.ts'

type Rule = [kind: Kind, from: string, to?: string, weights?: number[], id?: string]
/** Claims are small letters, sources are capitals, and rules have the ids given to them, or else numbers. */
const world = (claims: string, sources: string, ...rules: Rule[]): Weighable => {
  const given = new Map(rules.map(([, , , weights = [0.8]], i) => [rules[i][4] ?? String(i), weights]))
  return {
    assertions: [...claims].map((id) => ({ id }) as Assertion), sources: [...sources].map((id) => ({ id }) as Source),
    hyperedges: rules.map(([kind, from, to, , id], i) => ({ id: id ?? String(i), kind, from: [...from], ...(to && { to }) }) as Hyperedge),
    weights: (h) => given.get(h.id)!,
  }
}
const middle = ({ low, high }: { low: number; high: number }) => (low + high) / 2
const width = ({ low, high }: { low: number; high: number }) => high - low

test('the result is the same as trying every combination of true and false', () => {
  const worlds = [
    world('abcd', 'ST', ['states', 'S', 'a'], ['states', 'S', 'b'], ['states', 'T', 'b'], ['implies', 'ab', 'c'], ['contradicts', 'd', 'c'], ['at-most-one', 'bcd']),
    world('abcde', 'S', ['states', 'S', 'a', [0.9], 'said'], ['contradicts', 'b', 'said'], ['implies', 'a', 'c', [0.6], 'rule'], ['contradicts', 'd', 'rule'], ['implies', 'e', 'S'], ['at-least-one', 'cde']),
    world('abcdef', '', ['implies', 'a', 'b'], ['implies', 'b', 'c'], ['implies', 'c', 'a'], ['contradicts', 'ad', 'e'], ['at-most-one', 'ef'], ['at-least-one', 'af']),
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

test('nothing is known about a claim that nothing is linked to', () => assert.ok(width(weigh(world('a', '')).get('a')!) > 0.5))

test('what speaks for a claim makes it likelier, and what speaks against it less likely', () => {
  const found = weigh(world('abcd', 'S', ['states', 'S', 'a'], ['implies', 'a', 'b'], ['contradicts', 'a', 'c']))
  assert.ok(middle(found.get('b')!) > middle(found.get('d')!) + 0.1)
  assert.ok(middle(found.get('c')!) < middle(found.get('d')!) - 0.1)
})

test('a claim that requires something false is unlikely itself', () => {
  const found = weigh(world('abcd', 'ST', ['states', 'S', 'a'], ['states', 'T', 'a'], ['contradicts', 'a', 'b', [0.95]], ['implies', 'c', 'b', [0.95]]))
  assert.ok(middle(found.get('c')!) < middle(found.get('d')!) - 0.1)
})

test('a source does not look worse for saying much', () => {
  const found = weigh(world('abcdefgh', 'ST', ...[...'abcdefgh'].map((c): Rule => ['states', 'S', c])))
  assert.ok(Math.abs(middle(found.get('S')!) - middle(found.get('T')!)) < 0.05)
})

test('ten remarks from one source move a claim less than ten from different ones', () => {
  const claims = 'abcdefghij'
  const from = (source: (i: number) => string) => weigh(world(`${claims}z`, 'ABCDEFGHIJ', ...[...claims].flatMap((c, i): Rule[] => [['states', source(i), c, [0.9], `s${i}`], ['implies', c, 'z', [0.3], `i${i}`]])))
  const [one, many] = [from(() => 'A'), from((i) => 'ABCDEFGHIJ'[i])]
  assert.ok(one.get('z')!.low < many.get('z')!.low)
})

test('claims that nothing backs do not move what they speak for', () => {
  const claims = 'abcdefghij'
  const [none, ten] = [weigh(world('z', '')), weigh(world(`${claims}z`, '', ...[...claims].map((c): Rule => ['implies', c, 'z', [0.5]])))]
  assert.ok(Math.abs(middle(ten.get('z')!) - middle(none.get('z')!)) < 0.06)
})

test('people who disagree about a weight make the range wider', () => {
  const given = (weights: number[]) => width(weigh(world('ab', 'ST', ['states', 'S', 'a', [0.99, 0.99, 0.99, 0.99]], ['states', 'T', 'a', [0.99, 0.99, 0.99, 0.99]], ['implies', 'a', 'b', weights])).get('b')!)
  assert.ok(given([0.95, 0.95, 0.95, 0.95]) < given([0.95, 0.95, 0, 0]))
})

test('doubting a rule takes away what it did', () => {
  const rules: Rule[] = [['states', 'S', 'a'], ['contradicts', 'a', 'b', [0.9], 'rule'], ['states', 'T', 'c'], ['states', 'U', 'c']]
  const [before, after] = [weigh(world('abc', 'STU', ...rules)), weigh(world('abc', 'STU', ...rules, ['contradicts', 'c', 'rule', [0.95]]))]
  assert.ok(middle(after.get('b')!) > middle(before.get('b')!) + 0.05)
})

test('the same records always give the same ranges, and records elsewhere do not change them', () => {
  const rules: Rule[] = [['states', 'S', 'a', [0.9], 'x'], ['implies', 'a', 'b', [0.5], 'y']]
  const found = weigh(world('ab', 'S', ...rules))
  assert.deepEqual(weigh(world('ab', 'S', ...rules)), found)
  const more = weigh(world('abcd', 'ST', ...rules, ['states', 'T', 'c', [0.9], 'z']))
  for (const [id, range] of found) assert.deepEqual(more.get(id), range)
})

test('what hangs together too much is left out, and the rest is not', () => {
  const tangled = 'abcdefghijklmnopqrst'
  const found = weigh(world(`${tangled}z`, '', ['at-most-one', tangled]))
  assert.deepEqual([...found.keys()], ['z'])
})
