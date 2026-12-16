// What the app may ask for. Every answer is about one record's surroundings, so a database can
// give it from a few index lookups, however many records there are in total.
import { phraseKey, type Assertion, type Entry, type Evaluation, type Phrase, type Primitive, type Question, type Relationship } from './model.ts'

/** A question, its beliefs, what is linked to them, and the questions linked to that. */
export type Neighbourhood = {
  question: Question
  nodes: Primitive[]
  relationships: Relationship[]
  /** How many assertions are about each node or relationship. Those without any are left out. */
  assertions: Map<string, number>
  /** How many reasons are given for each relationship. They are read there and not drawn. */
  reasons: Map<string, number>
}

export type Link = { relationship: Relationship; from: Primitive; to: Primitive | Link }
export type Discussed = { assertion: Assertion; agree: number; disagree: number; reasons: Link[]; replies: Discussed[] }

/** One record with everything directly attached to it. */
export type Around = {
  record: Primitive | Relationship
  /** Everything linked to the record. For a relationship, these are the reasons given for it. */
  links: Link[]
  /** The two ends, if the record is a relationship. */
  itself?: Link
  discussion: Discussed[]
}

export interface Store {
  searchQuestions(text: string, limit: number): Promise<Question[]>
  neighbourhood(questionId: string): Promise<Neighbourhood | undefined>
  around(id: string): Promise<Around | undefined>
  /** All phrases by `phraseKey`, also under their earlier wordings. */
  phrases(): Promise<Map<string, Phrase>>
}

/** Holds all records in memory. Stands in for a server for as long as there are few of them. */
export class MemoryStore implements Store {
  private latest = new Map<string, Entry>()
  private links = new Map<string, Relationship[]>()
  private about = new Map<string, Assertion[]>()
  private evaluations = new Map<string, Evaluation[]>()
  private phrased = new Map<string, Phrase>()

  constructor(entries: Entry[]) {
    for (const e of entries) if (e.version > (this.latest.get(e.id)?.version ?? 0)) this.latest.set(e.id, e)
    for (const e of entries) if (e.type === 'phrase') this.phrased.set(phraseKey(e.use, e.text), this.latest.get(e.id) as Phrase)
    const add = <T>(index: Map<string, T[]>, key: string, value: T) => void (index.get(key)?.push(value) ?? index.set(key, [value]))
    for (const e of this.latest.values()) {
      if (e.type === 'relationship') { add(this.links, e.from, e); add(this.links, e.to, e) }
      if (e.type === 'assertion') add(this.about, e.target, e)
      if (e.type === 'evaluation') add(this.evaluations, e.assertion, e)
    }
  }

  private node = (id: string) => this.latest.get(id) as Primitive
  private linksOf = (id: string) => this.links.get(id) ?? []
  private linkedTo = (id: string) => this.linksOf(id).map((r) => this.node(r.from === id ? r.to : r.from))
  private link = (relationship: Relationship): Link => {
    const to = this.latest.get(relationship.to) as Primitive | Relationship
    return { relationship, from: this.node(relationship.from), to: to.type === 'relationship' ? this.link(to) : to }
  }

  async searchQuestions(text: string, limit: number) {
    const words = text.toLowerCase().split(/\s+/).filter(Boolean)
    const found: Question[] = []
    for (const e of this.latest.values()) {
      if (found.length >= limit) break
      if (e.type === 'question' && words.every((w) => e.text.toLowerCase().includes(w))) found.push(e)
    }
    return found
  }

  async neighbourhood(questionId: string): Promise<Neighbourhood | undefined> {
    const question = this.latest.get(questionId)
    if (question?.type !== 'question') return undefined
    const nodes = new Map<string, Primitive>([[question.id, question]])
    // Assertions and the reasons for links are read on the record they are about, so they are counted here and not drawn.
    const take = (found: (Primitive | Relationship)[]) => (found.filter((n) => n.type !== 'relationship') as Primitive[]).filter((n) => n.type !== 'assertion' && !nodes.has(n.id) && nodes.set(n.id, n))

    const first = take(this.linkedTo(question.id))
    const second = take(first.filter((n) => n.type === 'belief').flatMap((b) => this.linkedTo(b.id)))
    const outer = [...first.filter((n) => n.type === 'evidence'), ...second.filter((n) => n.type !== 'question')]
    take(outer.flatMap((n) => this.linkedTo(n.id)).filter((n) => n.type === 'question'))

    const relationships = new Map<string, Relationship>()
    for (const id of nodes.keys()) for (const r of this.linksOf(id)) if (nodes.has(r.from) && nodes.has(r.to)) relationships.set(r.id, r)
    const assertions = new Map<string, number>()
    for (const id of [...nodes.keys(), ...relationships.keys()]) {
      const count = this.about.get(id)?.length
      if (count) assertions.set(id, count)
    }
    const reasons = new Map<string, number>()
    for (const id of relationships.keys()) if (this.linksOf(id).length) reasons.set(id, this.linksOf(id).length)
    return { question, nodes: [...nodes.values()], relationships: [...relationships.values()], assertions, reasons }
  }

  async around(id: string): Promise<Around | undefined> {
    const record = this.latest.get(id)
    if (!record || record.type === 'evaluation' || record.type === 'phrase') return undefined
    return {
      record,
      links: this.linksOf(id).map(this.link),
      itself: record.type === 'relationship' ? this.link(record) : undefined,
      discussion: this.discussionOf(id),
    }
  }

  async phrases() { return this.phrased }

  private discussionOf = (id: string): Discussed[] => (this.about.get(id) ?? []).map((assertion) => {
    // Someone who evaluates twice has changed their mind, so only the last one counts.
    const verdicts = new Map<string, Evaluation>()
    for (const e of this.evaluations.get(assertion.id) ?? []) {
      if (e.assertionVersion === assertion.version && e.created >= (verdicts.get(e.author)?.created ?? '')) verdicts.set(e.author, e)
    }
    const agree = [...verdicts.values()].filter((e) => e.agrees).length
    return { assertion, agree, disagree: verdicts.size - agree, reasons: this.linksOf(assertion.id).map(this.link), replies: this.discussionOf(assertion.id) }
  })
}
