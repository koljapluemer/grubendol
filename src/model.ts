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
/** Something you can agree or disagree with, about exactly one other record. */
export type Assertion = Base & { type: 'assertion'; text: string; target: string }
/** Reads as a sentence: from, label, to. The label is for people. No code may depend on its wording. */
export type Relationship = Base & { type: 'relationship'; from: string; to: string; label: string }
/** One author's verdict on one version of an assertion, so that it never carries over to a later wording. */
export type Evaluation = Base & { type: 'evaluation'; assertion: string; assertionVersion: number; agrees: boolean }

export type Primitive = Question | Belief | Evidence | Assertion
export type Entry = Primitive | Relationship | Evaluation

const FIELDS: Record<Entry['type'], { required: string[]; optional?: string[] }> = {
  question: { required: ['text'] },
  belief: { required: ['text'] },
  evidence: { required: ['text', 'source'], optional: ['quote'] },
  assertion: { required: ['text', 'target'] },
  relationship: { required: ['from', 'to', 'label'] },
  evaluation: { required: ['assertion', 'assertionVersion', 'agrees'] },
}
const BASE = ['type', 'id', 'version', 'author', 'created']
const PRIMITIVES = ['question', 'belief', 'evidence', 'assertion']
const UUID_V7 = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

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
    if (e.type === 'assertion' && ![...PRIMITIVES, 'relationship'].includes(typeOf(e.target)!)) say(`can't be about ${typeOf(e.target) ?? 'something missing'}`)
    if (e.type === 'relationship') {
      for (const end of [e.from, e.to]) if (!PRIMITIVES.includes(typeOf(end)!)) say(`can't connect ${typeOf(end) ?? 'something missing'}`)
      if (e.from === e.to) say('can\'t connect a record to itself')
    }
    if (e.type === 'evaluation') {
      if (typeOf(e.assertion) !== 'assertion') say('only assertions can be evaluated')
      else if (!versions.get(e.assertion)!.some((a) => a.version === e.assertionVersion)) say('evaluates a version that doesn\'t exist')
    }
  }

  // An assertion about an assertion must lead to something that isn't one.
  for (const [id, [first]] of versions) {
    const seen = new Set<string>()
    let at: Entry | undefined = first
    while (at?.type === 'assertion' && !seen.has(at.id)) { seen.add(at.id); at = versions.get(at.target)?.[0] }
    if (at?.type === 'assertion') problems.push(`assertion ${id}: is in a circle of assertions about each other`)
  }
  return problems
}
