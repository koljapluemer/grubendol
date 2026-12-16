// The records everything is made of. README.md explains them in words.
// Records never change: an edit adds the next version under the same id.

type Base = {
  /** Globally unique and without meaning (UUIDv7). */
  id: string
  version: number
  /** "person/<name>" or "agent/<name>". */
  author: string
  /** ISO 8601. */
  created: string
}

export type Question = Base & { type: 'question'; text: string }
export type Belief = Base & { type: 'belief'; text: string }
export type Evidence = Base & { type: 'evidence'; text: string; source: { title: string; url?: string }; quote?: string }
/** A judgement of exactly one other record, worded so that it could be made about any topic. Best taken from the phrases. */
export type Assertion = Base & { type: 'assertion'; text: string; target: string }
/** Reads as a sentence: from, label, to. The label is for people, and best taken from the phrases. No code may depend on its wording.
 * It can lead to another relationship or an assertion, to give a reason for it. */
export type Relationship = Base & { type: 'relationship'; from: string; to: string; label: string }
/** One author's verdict on one version of an assertion, so that it never carries over to a later wording. */
export type Evaluation = Base & { type: 'evaluation'; assertion: string; assertionVersion: number; agrees: boolean }

/**
 * Where a phrase sits among all others: those that mean nearly the same have nearly the same colour. `hue` is in degrees,
 * and `strength` goes from 0 for grey to 1. How light it is drawn is up to the view, so that it works on any background.
 */
export type Color = { hue: number; strength: number }
/** A wording offered for assertions about, or for labels between, the given types of record. */
export type Phrase = Base & { type: 'phrase'; text: string; color: Color } & (
  | { use: 'assertion'; about: Target[] }
  | { use: 'label'; from: Primitive['type'][]; to: Target[] })
export type Target = Primitive['type'] | 'relationship'

export type Primitive = Question | Belief | Evidence | Assertion
export type Entry = Primitive | Relationship | Evaluation | Phrase

const FIELDS: Record<Entry['type'], { required: string[]; optional?: string[] }> = {
  question: { required: ['text'] },
  belief: { required: ['text'] },
  evidence: { required: ['text', 'source'], optional: ['quote'] },
  assertion: { required: ['text', 'target'] },
  relationship: { required: ['from', 'to', 'label'] },
  evaluation: { required: ['assertion', 'assertionVersion', 'agrees'] },
  phrase: { required: ['use', 'text', 'color'], optional: ['about', 'from', 'to'] },
}
const BASE = ['type', 'id', 'version', 'author', 'created']
const PRIMITIVES = ['question', 'belief', 'evidence', 'assertion']
const TARGETS = [...PRIMITIVES, 'relationship']
const UUID_V7 = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

/** What a phrase is found by. */
export const phraseKey = (use: Phrase['use'], text: string) => `${use} ${text}`

/** One record per line. */
export const parseEntries = (jsonl: string) => jsonl.split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l) as Entry)

/** Everything that is wrong with a complete set of records, in words. */
export function problemsIn(entries: Entry[]): string[] {
  const problems: string[] = []
  const versions = new Map<string, Entry[]>()
  for (const e of entries) versions.set(e.id, [...(versions.get(e.id) ?? []), e])
  const typeOf = (id: string) => versions.get(id)?.[0].type

  for (const [id, all] of versions) {
    if (!UUID_V7.test(id)) problems.push(`${id}: the id must be a UUIDv7`)
    if (all.some((e) => e.type !== all[0].type)) problems.push(`${id}: an edit can't change the type`)
    const numbers = all.map((e) => e.version).sort((a, b) => a - b)
    if (numbers.some((n, i) => n !== i + 1)) problems.push(`${id}: versions must count up from 1, but are ${numbers.join(', ')}`)
  }

  for (const e of entries) {
    const say = (problem: string) => problems.push(`${e.type} ${e.id}: ${problem}`)
    const fields = FIELDS[e.type]
    if (!fields) { say('unknown type'); continue }
    const has = e as unknown as Record<string, unknown>
    for (const f of [...BASE, ...fields.required]) if (has[f] === undefined || has[f] === '') say(`needs "${f}"`)
    for (const f of Object.keys(e)) if (![...BASE, ...fields.required, ...(fields.optional ?? [])].includes(f)) say(`unknown field "${f}"`)
    if (Number.isNaN(Date.parse(e.created))) say('"created" must be a date')

    if (e.type === 'question' && !e.text?.endsWith('?')) say('must end with a question mark')
    if (e.type === 'evidence') {
      if (!e.source?.title) say('the source needs a title')
      if (e.source?.url !== undefined && !/^https?:\/\//.test(e.source.url)) say('the source\'s url must start with http:// or https://')
    }
    if (e.type === 'assertion' && !TARGETS.includes(typeOf(e.target)!)) say(`can't be about ${typeOf(e.target) ?? 'something missing'}`)
    if (e.type === 'relationship') {
      if (!PRIMITIVES.includes(typeOf(e.from)!)) say(`can't start at ${typeOf(e.from) ?? 'something missing'}`)
      if (!TARGETS.includes(typeOf(e.to)!)) say(`can't lead to ${typeOf(e.to) ?? 'something missing'}`)
      if (e.from === e.to) say('can\'t connect a record to itself')
    }
    if (e.type === 'phrase') {
      const { hue, strength } = e.color ?? {}
      if (!(hue >= 0 && hue < 360 && strength >= 0 && strength <= 1)) say('the color needs a hue from 0 to 360 and a strength from 0 to 1')
      const types = (found: unknown, allowed: string[]) => Array.isArray(found) && found.length > 0 && found.every((t) => allowed.includes(t))
      const fits = e.use === 'assertion' ? types(e.about, TARGETS) && !has.from && !has.to
        : e.use === 'label' && types(e.from, PRIMITIVES) && types(e.to, TARGETS) && !has.about
      if (!fits) say('must be an assertion "about" some types, or a label "from" some types "to" others')
    }
    if (e.type === 'evaluation') {
      if (typeOf(e.assertion) !== 'assertion') say('only assertions can be evaluated')
      else if (!versions.get(e.assertion)!.some((a) => a.version === e.assertionVersion)) say('evaluates a version that doesn\'t exist')
    }
  }

  // Assertions and relationships can be about each other, but must in the end lead to something that is neither.
  const latest = new Map([...versions].map(([id, all]) => [id, all.reduce((a, b) => (b.version > a.version ? b : a))]))
  const next = (e?: Entry) => (e?.type === 'assertion' ? e.target : e?.type === 'relationship' ? e.to : undefined)
  for (const [id, e] of latest) {
    const seen = new Set<string>()
    let at: string | undefined = id
    while (at && !seen.has(at)) { seen.add(at); at = next(latest.get(at)) }
    if (at) problems.push(`${e.type} ${id}: leads round in a circle`)
  }

  // The same judgement twice would split the evaluations, and the same phrase twice could have two colours.
  const taken = new Set<string>()
  for (const e of latest.values()) {
    const key = e.type === 'assertion' ? `${e.target} ${e.text}` : e.type === 'phrase' ? phraseKey(e.use, e.text) : undefined
    if (key && taken.has(key)) problems.push(`${e.type} ${e.id}: "${(e as Assertion | Phrase).text}" is already there`)
    if (key) taken.add(key)
  }
  return problems
}
