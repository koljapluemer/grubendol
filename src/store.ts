// What the app may ask for. Every answer is about one record's surroundings, so a database can
// give it from a few index lookups, however many records there are in total.
import { phraseKey, type Assertion, type Card, type Entry, type Evaluation, type Phrase, type Question, type Relationship } from './model.ts'

/** A question, its beliefs, whatever leads to them through other beliefs, and the questions linked to all that. */
export type Neighbourhood = {
  question: Question
  nodes: Card[]
  relationships: Relationship[]
  /** The assertions about each node or relationship. Those without any are left out. */
  assertions: Map<string, Assertion[]>
}

export type Link = { relationship: Relationship; from: Card; to: Card }
export type Verdicts = { agree: number; disagree: number }
export type Discussed = Verdicts & { assertion: Assertion }

/** One record with everything directly attached to it. */
export type Around = {
  record: Card | Assertion | Relationship
  links: Link[]
  /** The two ends, if the record is a relationship. */
  itself?: Link
  /** How people judge the record, if it is an assertion or relationship. */
  verdicts?: Verdicts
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
      if (e.type === 'evaluation') add(this.evaluations, e.target, e)
    }
  }

  private node = (id: string) => this.latest.get(id) as Card
  private linksOf = (id: string) => this.links.get(id) ?? []
  private linkedTo = (id: string) => this.linksOf(id).map((r) => this.node(r.from === id ? r.to : r.from))
  private link = (relationship: Relationship): Link => ({ relationship, from: this.node(relationship.from), to: this.node(relationship.to) })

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
    const nodes = new Map<string, Card>([[question.id, question]])
    const take = (found: Card[]) => found.filter((n) => !nodes.has(n.id) && nodes.set(n.id, n))

    // Beliefs lead on to what argues for or against them, which is often another belief. Evidence and other questions end the way,
    // and so does a belief that answers another question: what leads to it is shown with that question.
    const leadsOn = (n: Card) => n.type === 'belief' && this.linkedTo(n.id).every((m) => m.type !== 'question' || m.id === question.id)
    let ring = take(this.linkedTo(question.id))
    const reached = [...ring]
    for (let first = true; ring.length; first = false) {
      reached.push(...(ring = take(ring.filter((n) => n.type === 'belief' && (first || leadsOn(n))).flatMap((b) => this.linkedTo(b.id)))))
    }
    take(reached.filter((n) => n.type === 'evidence').flatMap((n) => this.linkedTo(n.id)).filter((n) => n.type === 'question'))

    const relationships = new Map<string, Relationship>()
    for (const id of nodes.keys()) for (const r of this.linksOf(id)) if (nodes.has(r.from) && nodes.has(r.to)) relationships.set(r.id, r)
    const assertions = new Map<string, Assertion[]>()
    for (const id of [...nodes.keys(), ...relationships.keys()]) {
      const about = this.about.get(id)
      if (about) assertions.set(id, about)
    }
    return { question, nodes: [...nodes.values()], relationships: [...relationships.values()], assertions }
  }

  async around(id: string): Promise<Around | undefined> {
    const record = this.latest.get(id)
    if (!record || record.type === 'evaluation' || record.type === 'phrase') return undefined
    return {
      record,
      links: this.linksOf(id).map(this.link),
      itself: record.type === 'relationship' ? this.link(record) : undefined,
      verdicts: record.type === 'relationship' || record.type === 'assertion' ? this.verdictsOn(record) : undefined,
      discussion: (this.about.get(id) ?? []).map((assertion) => ({ assertion, ...this.verdictsOn(assertion) })),
    }
  }

  async phrases() { return this.phrased }

  private verdictsOn = (record: Assertion | Relationship): Verdicts => {
    // Someone who evaluates twice has changed their mind, so only the last one counts.
    const verdicts = new Map<string, Evaluation>()
    for (const e of this.evaluations.get(record.id) ?? []) {
      if (e.targetVersion === record.version && e.created >= (verdicts.get(e.author)?.created ?? '')) verdicts.set(e.author, e)
    }
    const agree = [...verdicts.values()].filter((e) => e.agrees).length
    return { agree, disagree: verdicts.size - agree }
  }
}
