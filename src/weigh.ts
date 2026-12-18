// Works out how likely each assertion is, as a range, from the hyperedges between them and the weights people gave those.
// docs/roadmap/sources-assertions-and-hyperedges.md says what it can't do.
import { addTo } from './collect.ts'
import { membersOf, type Assertion, type Hyperedge, type Source } from './model.ts'

/** The middle 80% of what comes out if nobody knows the weights and the starting odds exactly. The less is known, the wider. */
export type Range = { low: number; high: number }
/** `weights` holds what each person thinks of a hyperedge, its author included. */
export type Weighable = { assertions: Assertion[]; sources: Source[]; hyperedges: Hyperedge[]; weights: (h: Hyperedge) => number[] }

const DRAWS = 200
/** No rule is certain, so a single wrong one can't settle anything by itself. */
const MOST = 0.99
/** Graphs whose rules are so tangled that more than this many claims have to be looked at together take too long. */
export const WIDEST = 16

type Factor = { vars: number[]; table: (draw: number[]) => Float64Array }
/** What is true or false together, with its variables in ascending order. The first one changes fastest in a table. */
type Clique = { vars: number[]; own: number; parent: number; factors: { factor: Factor; at: Uint16Array | Uint32Array }[]; toParent: Uint32Array; upAt: Uint32Array }

/** Which entry of a smaller table each entry of a larger one belongs to. */
function indexInto(vars: number[], part: number[]) {
  const bits = part.map((v) => vars.indexOf(v))
  return Uint32Array.from({ length: 2 ** vars.length }, (_, i) => bits.reduce((sum, bit, j) => sum + (((i >> bit) & 1) << j), 0))
}

/** Arranges the variables in a tree of cliques, always taking out the one with the fewest neighbours. Undefined if that gets too wide. */
export function cliquesOf(count: number, factors: Factor[]): Clique[] | undefined {
  const near = Array.from({ length: count }, () => new Set<number>())
  for (const { vars } of factors) for (const a of vars) for (const b of vars) if (a !== b) near[a].add(b)
  const left = new Set(near.keys()), turn = new Map<number, number>()
  const raw: { own: number; others: number[] }[] = []
  while (left.size) {
    let own = -1
    for (const v of left) if (own < 0 || near[v].size < near[own].size) own = v
    const others = [...near[own]].sort((a, b) => a - b)
    if (others.length + 1 > WIDEST) return undefined
    for (const a of others) { near[a].delete(own); for (const b of others) if (a !== b) near[a].add(b) }
    left.delete(own)
    turn.set(own, raw.length)
    raw.push({ own, others })
  }
  const cliques = raw.map(({ own, others }): Clique => {
    const vars = [...others, own].sort((a, b) => a - b)
    return { vars, own, parent: Math.min(...others.map((v) => turn.get(v)!)), factors: [], toParent: indexInto(vars, others), upAt: new Uint32Array() }
  })
  cliques.forEach((c, i) => { if (raw[i].others.length) c.upAt = indexInto(cliques[c.parent].vars, raw[i].others) })
  for (const factor of factors) {
    const c = cliques[Math.min(...factor.vars.map((v) => turn.get(v)!))]
    c.factors.push({ factor, at: indexInto(c.vars, factor.vars) })
  }
  return cliques
}

/** How likely each variable is to be true, worked out exactly: once up the tree and once down again. */
export function marginals(cliques: Clique[], draw: number[], count: number) {
  const tables = cliques.map((c) => {
    const table = new Float64Array(2 ** c.vars.length).fill(1)
    for (const { factor, at } of c.factors) { const t = factor.table(draw); for (let i = 0; i < table.length; i++) table[i] *= t[at[i]] }
    return table
  })
  const sumUp = (c: Clique, table: Float64Array) => {
    const sums = new Float64Array(table.length / 2)
    for (let i = 0; i < table.length; i++) sums[c.toParent[i]] += table[i]
    const total = sums.reduce((a, b) => a + b)
    return sums.map((s) => s / total)
  }
  const ups = cliques.map((c, i) => {
    const up = sumUp(c, tables[i])
    if (c.parent < Infinity) { const above = tables[c.parent]; for (let j = 0; j < above.length; j++) above[j] *= up[c.upAt[j]] }
    return up
  })
  const found = new Float64Array(count)
  for (let i = cliques.length - 1; i >= 0; i--) {
    const c = cliques[i], table = tables[i]
    if (c.parent < Infinity) {
      const above = tables[c.parent], down = new Float64Array(table.length / 2)
      for (let j = 0; j < above.length; j++) down[c.upAt[j]] += above[j]
      for (let j = 0; j < table.length; j++) table[j] *= down[c.toParent[j]] / ups[i][c.toParent[j]]
    }
    const bit = 1 << c.vars.indexOf(c.own)
    let yes = 0, all = 0
    for (let j = 0; j < table.length; j++) { all += table[j]; if (j & bit) yes += table[j] }
    // Keeps the numbers from shrinking towards nothing in a deep tree.
    for (let j = 0; j < table.length; j++) table[j] /= all
    found[c.own] = yes / all
  }
  return found
}

/** Always gives the same numbers for the same id and draw, so adding a record elsewhere doesn't shake the others. */
function random(id: string, draw: number, use: number) {
  let h = 2166136261 ^ (draw * 31 + use)
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619)
  h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909)
  return ((h ^ (h >>> 16)) >>> 0) / 2 ** 32
}

/** One person's weight, picked by chance, and somewhat off: the fewer people have judged it, the more. So people who disagree make the result vary. */
export function weightIn(h: Hyperedge, given: number[], draw: number) {
  const one = given[Math.floor(random(h.id, draw, 0) * given.length)]
  return Math.min(MOST, Math.max(0, one + (random(h.id, draw, 1) - 0.5) * 0.6 / Math.sqrt(given.length)))
}

/** What the hyperedges say in numbers, for one draw after another. The second function gives how likely each record is to be true. */
export function graphOf({ assertions, sources, hyperedges, weights }: Weighable) {
  const rules = hyperedges.filter((h) => h.kind !== 'answers')
  const judged = new Set(rules.map((h) => h.to))
  const ids = [...new Set([...assertions, ...sources, ...rules.filter((h) => judged.has(h.id))].map((e) => e.id))].sort()
  const index = new Map(ids.map((id, i) => [id, i]))
  const claims = new Set(assertions.map((a) => a.id))
  const sound = new Set(sources.map((s) => s.id))
  const rule = new Map(rules.map((h) => [h.id, h]))
  /** Nobody knows how likely a claim was to begin with, so that is anything from unlikely to likely. Most sources are sound. */
  const before = (id: string, draw: number) => {
    const h = rule.get(id)
    return h ? weightIn(h, weights(h), draw) : sound.has(id) ? 0.6 + 0.35 * random(id, draw, 0) : 0.15 + 0.7 * random(id, draw, 0)
  }
  const factors: Factor[] = ids.map((id, i): Factor => ({ vars: [i], table: ([draw]) => { const p = before(id, draw); return Float64Array.of(1 - p, p) } }))
  for (const h of rules) {
    const own = index.get(h.id)
    const vars = [...membersOf(h), ...(own === undefined ? [] : [h.id])].map((id) => index.get(id)!)
    const pairs = h.kind === 'at-most-one' || h.kind === 'at-least-one'
    const from = 2 ** h.from.length - 1
    factors.push({
      vars,
      table: ([draw]) => {
        const weight = weightIn(h, weights(h), draw)
        const balanced = h.kind !== 'states' && claims.has(h.to!)
        const start = balanced || pairs ? 0.5 : before(h.to!, draw)
        return Float64Array.from({ length: 2 ** vars.length }, (_, i) => {
          // If other rules say whether this one holds, its weight is in how likely that is, and here it holds or it doesn't.
          const w = own === undefined ? weight : (i >> (vars.length - 1)) & 1 ? MOST : 0
          const members = i & from
          if (pairs) return (h.kind === 'at-least-one' ? members === 0 : (members & (members - 1)) !== 0) ? 1 - w : 1
          // If all of `from` are true, the rule settles `to` with the chance of its weight, and otherwise leaves it open.
          const to = (i >> h.from.length) & 1, way = h.kind === 'contradicts' ? -1 : 1
          const [yes, no] = [1 + way * w, 1 - way * w]
          // Over both cases this adds up to 1, so a source doesn't look worse for saying much, nor a claim for having many consequences.
          if (members === from) return (to ? yes : no) / (start * yes + (1 - start) * no)
          // A source that isn't sound says nothing about what it states, and a doubt that is unfounded takes nothing back.
          if (!balanced) return 1
          // But what would speak for a claim if it were true has to speak against it if it is false. Or else every claim would
          // push its conclusion just by being there, with nothing to back it. At even odds, both cases cancel out exactly.
          return 1 - (to ? way : -way) * w / from
        })
      },
    })
  }
  return { ids, factors }
}

/** The records that hang together through rules, so that one tangled topic doesn't leave all others without a range. */
function islands(count: number, factors: Factor[]) {
  const near = new Map<number, Factor[]>()
  for (const f of factors) for (const v of f.vars) addTo(near, v, f)
  const seen = new Set<number>(), found: { vars: number[]; factors: Factor[] }[] = []
  for (let start = 0; start < count; start++) {
    if (seen.has(start)) continue
    seen.add(start)
    const vars = [start], own = new Set<Factor>()
    for (const v of vars) for (const f of near.get(v) ?? []) { own.add(f); for (const n of f.vars) if (!seen.has(n)) { seen.add(n); vars.push(n) } }
    found.push({ vars, factors: [...own] })
  }
  return found
}

/** The ranges by id, for assertions, sources and the hyperedges that others judge. Those too tangled to work out are left out. */
export function weigh(given: Weighable): Map<string, Range> {
  const { ids, factors } = graphOf(given)
  const ranges = new Map<string, Range>()
  for (const island of islands(ids.length, factors)) {
    const at = new Map(island.vars.map((v, i) => [v, i]))
    const cliques = cliquesOf(island.vars.length, island.factors.map((f) => ({ ...f, vars: f.vars.map((v) => at.get(v)!) })))
    if (!cliques) continue
    const draws = Array.from({ length: DRAWS }, (_, draw) => marginals(cliques, [draw], island.vars.length))
    island.vars.forEach((v, i) => {
      const all = draws.map((d) => d[i]).sort((a, b) => a - b)
      ranges.set(ids[v], { low: all[Math.floor(DRAWS * 0.1)], high: all[Math.ceil(DRAWS * 0.9) - 1] })
    })
  }
  return ranges
}
