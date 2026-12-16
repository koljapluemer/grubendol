// The data model, shared by the checker and the graph view. README.md explains it in words.
import { parse } from 'yaml'

export const NODE_TYPES = ['question', 'belief', 'evidence', 'thing'] as const
export type NodeType = (typeof NODE_TYPES)[number]
type Type = NodeType | 'assertion' | 'rating'

/** Verbs the app understands, with what may stand on each side. Any other verb is allowed and shown, but nothing is worked out from it. */
export const VERBS: Record<string, { from?: NodeType[]; to: Type[]; needsWhy: boolean }> = {
  'answers': { from: ['belief'], to: ['question'], needsWhy: false },
  'part of': { from: ['question'], to: ['question'], needsWhy: false },
  'about': { from: ['question', 'belief', 'evidence'], to: ['thing'], needsWhy: false },
  'origin': { from: ['evidence'], to: ['thing'], needsWhy: false },
  'expected if': { from: ['evidence'], to: ['belief'], needsWhy: true },
  'surprising if': { from: ['evidence'], to: ['belief'], needsWhy: true },
  'argues for': { from: ['evidence', 'belief'], to: ['belief'], needsWhy: false },
  'argues against': { from: ['evidence', 'belief'], to: ['belief'], needsWhy: false },
  'requires': { from: ['belief'], to: ['belief'], needsWhy: true },
  'bears on': { from: ['question', 'evidence'], to: ['question', 'belief', 'evidence', 'assertion'], needsWhy: false },
  'doubts': { to: ['belief', 'evidence', 'assertion'], needsWhy: true },
  'replaces': { from: ['question', 'belief', 'evidence', 'thing'], to: ['question', 'belief', 'evidence', 'thing'], needsWhy: true },
}
/** These can be written as a field on the node itself. They become ordinary assertions, so people can still comment on them. */
const SHORTHAND = ['answers', 'part of', 'about', 'origin']

export type Data = { what: string; value: number; low?: number; high?: number; unit: string; at?: string }
type Base = { id: string; by: string; at: string; file: string }
export type Node = Base & {
  type: NodeType; text: string; what?: string; 'judged by'?: string
  cite?: string; link?: string; quote?: string; where?: string; data?: Data
}
export type Assertion = Base & { type: 'assertion'; from?: string; verb?: string; to: string[]; why?: string; says?: string }
export type Rating = Base & { type: 'rating'; on: string; probability?: number; agree?: number; why?: string }

const FIELDS: Record<Type, string[]> = {
  question: ['text', 'judged by', 'part of', 'about'],
  belief: ['text', 'answers', 'about'],
  evidence: ['text', 'cite', 'link', 'quote', 'where', 'data', 'about', 'origin'],
  thing: ['text', 'what'],
  assertion: ['from', 'verb', 'to', 'why', 'says'],
  rating: ['on', 'probability', 'agree', 'why'],
}
const list = (x: unknown): string[] => (x === undefined ? [] : Array.isArray(x) ? x : [x as string])

export class Graph {
  nodes = new Map<string, Node>()
  assertions = new Map<string, Assertion>()
  ratings: Rating[] = []
  problems: string[] = []

  constructor(files: Record<string, string>) {
    for (const [file, text] of Object.entries(files)) {
      for (const batch of parse(text) as { by: string; at: string; adds: Record<string, unknown>[] }[]) {
        if (!batch.by || !batch.at) this.problems.push(`${file}: a batch needs "by" and "at"`)
        for (const raw of batch.adds) this.add(raw, { by: batch.by, at: batch.at, file })
      }
    }
    this.check()
    const replaced = new Set([...this.assertions.values()].flatMap((a) => (a.verb === 'replaces' ? a.to : [])))
    for (const id of replaced) this.nodes.delete(id)
  }

  private add(raw: Record<string, unknown>, base: Omit<Base, 'id'>) {
    const type = (Object.keys(FIELDS) as Type[]).find((t) => t in raw)
    if (!type) return void this.problems.push(`${base.file}: unknown kind of record: ${JSON.stringify(raw).slice(0, 80)}`)
    const unknown = Object.keys(raw).filter((k) => k !== type && !FIELDS[type].includes(k))
    if (unknown.length) this.problems.push(`${raw[type] ?? type}: unknown field ${unknown.join(', ')}`)

    if (type === 'rating') return void this.ratings.push({ ...(raw.rating as object), ...base, type, id: `rating ${this.ratings.length}` } as unknown as Rating)
    if (type === 'assertion') {
      // The name is only needed if something refers to the assertion. The fields can also be written inside { }.
      const named = typeof raw.assertion === 'string'
      const fields = (raw.assertion && !named ? raw.assertion : raw) as Omit<Assertion, 'to'> & { to: unknown }
      const extra = Object.keys(fields).filter((k) => k !== 'assertion' && !FIELDS.assertion.includes(k))
      if (extra.length) this.problems.push(`assertion from ${fields.from}: unknown field ${extra.join(', ')}`)
      const to = list(fields.to)
      const id = named ? (raw.assertion as string) : [fields.from, fields.verb ?? fields.says?.slice(0, 40), to.join('+')].filter(Boolean).join(' | ')
      return this.assert({ ...base, type, id, from: fields.from, verb: fields.verb, to, why: fields.why, says: fields.says })
    }
    const id = raw[type] as string
    if (this.nodes.has(id)) this.problems.push(`${id}: used twice`)
    this.nodes.set(id, { ...raw, ...base, type, id } as unknown as Node)
    for (const verb of SHORTHAND) for (const to of list(raw[verb])) this.assert({ ...base, type: 'assertion', id: `${id} | ${verb} | ${to}`, from: id, verb, to: [to] })
  }

  private assert(a: Assertion) {
    if (this.assertions.has(a.id)) this.problems.push(`${a.id}: used twice`)
    this.assertions.set(a.id, a)
  }

  private typeOf = (id: string): Type | undefined => this.nodes.get(id)?.type ?? (this.assertions.has(id) ? 'assertion' : undefined)

  private check() {
    const exists = (id: string, where: string) => this.typeOf(id) || void this.problems.push(`${where}: nothing is called "${id}"`)
    for (const n of this.nodes.values()) {
      if (!n.text) this.problems.push(`${n.id}: needs a text`)
      if (n.type === 'evidence' && !(n.link && n.cite)) this.problems.push(`${n.id}: evidence needs a link and a cite`)
    }
    for (const a of this.assertions.values()) {
      if (!a.to.length) this.problems.push(`${a.id}: needs a target`)
      for (const id of [a.from, ...a.to]) if (id !== undefined) exists(id, a.id)
      if (!a.verb && !a.says) this.problems.push(`${a.id}: needs a verb or something it says`)
      const rule = a.verb ? VERBS[a.verb] : undefined
      if (!rule) continue
      const from = a.from && this.typeOf(a.from)
      if (rule.from && !rule.from.includes(from as NodeType)) this.problems.push(`${a.id}: "${a.verb}" can't start from ${from ?? 'nothing'}`)
      for (const id of a.to) if (!rule.to.includes(this.typeOf(id)!)) this.problems.push(`${a.id}: "${a.verb}" can't point to ${this.typeOf(id)}`)
      if (rule.needsWhy && !a.why) this.problems.push(`${a.id}: "${a.verb}" needs a why`)
    }
    for (const r of this.ratings) {
      exists(r.on, r.id)
      const scale = r.probability !== undefined ? r.probability >= 0 && r.probability <= 1 : [1, 2, 3, 4, 5].includes(r.agree!)
      if (!scale) this.problems.push(`${r.id}: needs a probability from 0 to 1, or agree from 1 to 5`)
      if (r.probability !== undefined && this.typeOf(r.on) !== 'belief') this.problems.push(`${r.id}: only beliefs have a probability`)
      if (r.agree !== undefined && this.typeOf(r.on) !== 'assertion') this.problems.push(`${r.id}: "agree" is for assertions`)
    }
  }

  from = (id: string, ...verbs: string[]) => [...this.assertions.values()].filter((a) => a.from === id && (!verbs.length || verbs.includes(a.verb!)))
  to = (id: string, ...verbs: string[]) => [...this.assertions.values()].filter((a) => a.to.includes(id) && (!verbs.length || verbs.includes(a.verb!)))
  /** What people say about a record without starting from another one: comments and doubts. */
  notesOn = (id: string) => this.to(id).filter((a) => !a.from)
  rivals = (question: string) => this.to(question, 'answers').map((a) => a.from!)

  /** Who or what a piece of evidence depends on. Evidence that shares this counts once. */
  originOf(evidence: string) {
    return this.from(evidence, 'origin').map((a) => a.to[0]).sort().join('+') || this.nodes.get(evidence)!.link!
  }

  /**
   * How a belief stands among the rival answers to one question. Evidence counts only if it tells rivals apart,
   * so it must be surprising under some and not under all, and only if nobody has recorded a doubt about it.
   */
  standing(belief: string, question: string) {
    const rivals = this.rivals(question)
    const verdict = (evidence: string, b: string, verb: string) => this.from(evidence, verb).some((a) => a.to.includes(b))
    const counts = (evidence: string) => {
      const surprised = rivals.filter((b) => verdict(evidence, b, 'surprising if'))
      return surprised.length > 0 && surprised.length < rivals.length && !this.to(evidence, 'doubts').length
    }
    const groups = (verb: string) => {
      const evidence = [...new Set(this.to(belief, verb).map((a) => a.from!))].filter(counts)
      return new Set(evidence.map((e) => this.originOf(e))).size
    }
    return { against: groups('surprising if'), for: groups('expected if') }
  }
}
