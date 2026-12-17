// What the app may ask for. Every answer is about one record's surroundings, so a database can
// give it from a few index lookups, however many records there are in total.
import { broadQuestions, type EntryPoint } from './entry.ts'
import { hiddenWith, isWithdrawn, phraseKey, type Assertion, type Card, type Contribution, type Entry, type Evaluation, type Phrase, type Question, type Relationship } from './model.ts'

export type Verdicts = { agree: number; disagree: number }

/** Cards with links between them or to others, and how people judge all of those. */
export type Surroundings = {
  nodes: Card[]
  relationships: Relationship[]
  /** The assertions about each node or relationship. Those without any are left out. */
  assertions: Map<string, Assertion[]>
  /** How many besides the author agree with each of those assertions and relationships. Those nobody evaluated are left out. */
  verdicts: Map<string, Verdicts>
  /** What each node, relationship and assertion came from and was edited in, oldest first. */
  contributions: Map<string, Contribution[]>
}

/** A question, its beliefs, whatever leads to them through other beliefs, and the questions linked to all that. */
export type Neighbourhood = Surroundings & {
  question: Question
  /** The links from these nodes to others that don't belong here. */
  beyond: Relationship[]
}

export interface Store {
  /** Where to start: the broad questions, by the links that most who evaluated them accept. Unlike the rest, this is about all records, so a database would keep it up to date as links are added. */
  entryPoints(limit: number): Promise<EntryPoint[]>
  searchQuestions(text: string, limit: number): Promise<Question[]>
  neighbourhood(questionId: string): Promise<Neighbourhood | undefined>
  /** The cards with these ids and all of their links, wherever those lead. */
  cards(ids: string[]): Promise<Surroundings>
  /** All phrases by `phraseKey`, also under their earlier wordings. */
  phrases(): Promise<Map<string, Phrase>>
}

/** Holds all records in memory. Stands in for a server for as long as there are few of them. */
export class MemoryStore implements Store {
  private latest = new Map<string, Entry>()
  private links = new Map<string, Relationship[]>()
  private about = new Map<string, Assertion[]>()
  private evaluations = new Map<string, Evaluation[]>()
  private contributions = new Map<string, Contribution[]>()
  private phrased = new Map<string, Phrase>()

  constructor(entries: Entry[]) {
    for (const e of entries) if (e.version > (this.latest.get(e.id)?.version ?? 0)) this.latest.set(e.id, e)
    for (const e of entries) if (e.type === 'phrase' && !isWithdrawn(this.latest.get(e.id))) this.phrased.set(phraseKey(e.use, e.text), this.latest.get(e.id) as Phrase)
    for (const e of entries.toSorted((a, b) => a.version - b.version)) if (e.type !== 'contribution') {
      const before = this.contributions.get(e.id) ?? [], from = this.contributionOf(e)
      if (!before.includes(from)) this.contributions.set(e.id, [...before, from])
    }
    // Withdrawn records leave the view, and take their links and the assertions about them along. Their history stays in the records.
    const hidden = hiddenWith(this.latest.values())
    for (const [id, e] of this.latest) if (e.type !== 'contribution' && (isWithdrawn(e) || hidden.has(id))) this.latest.delete(id)
    const add = <T>(index: Map<string, T[]>, key: string, value: T) => void (index.get(key)?.push(value) ?? index.set(key, [value]))
    for (const e of this.latest.values()) {
      if (e.type === 'relationship') { add(this.links, e.from, e); add(this.links, e.to, e) }
      if (e.type === 'assertion') add(this.about, e.target, e)
      if (e.type === 'evaluation') add(this.evaluations, e.target, e)
    }
  }

  private contributionOf = (e: Exclude<Entry, Contribution>) => this.latest.get(e.contribution) as Contribution
  private node = (id: string) => this.latest.get(id) as Card
  private linksOf = (id: string) => this.links.get(id) ?? []
  private linkedTo = (id: string) => this.linksOf(id).map((r) => this.node(r.from === id ? r.to : r.from))

  async entryPoints(limit: number) {
    const all = [...this.latest.values()]
    // One link in the wrong direction would make a narrow question look broad, so those that most people reject don't count.
    const accepted = (r: Relationship) => { const { agree, disagree } = this.verdictsOn(r); return disagree <= agree }
    return broadQuestions(all.filter((e) => e.type === 'question'), all.filter((e) => e.type === 'relationship').filter(accepted)).slice(0, limit)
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

    const all = this.linksOfAll(nodes.keys())
    const within = (r: Relationship) => nodes.has(r.from) && nodes.has(r.to)
    return { question, ...this.judged([...nodes.values()], all.filter(within)), beyond: all.filter((r) => !within(r)) }
  }

  async cards(ids: string[]) {
    const nodes = ids.map(this.node).filter((n) => n && ['question', 'belief', 'evidence'].includes(n.type))
    return this.judged(nodes, this.linksOfAll(nodes.map((n) => n.id)))
  }

  private linksOfAll = (ids: Iterable<string>) => [...new Set([...ids].flatMap(this.linksOf))]

  private judged(nodes: Card[], relationships: Relationship[]): Surroundings {
    const assertions = new Map<string, Assertion[]>()
    const verdicts = new Map<string, Verdicts>()
    const count = (record: Assertion | Relationship) => {
      const found = this.verdictsOn(record)
      if (found.agree + found.disagree) verdicts.set(record.id, found)
    }
    for (const { id } of [...nodes, ...relationships]) {
      const about = this.about.get(id)
      if (about) { assertions.set(id, about); about.forEach(count) }
    }
    relationships.forEach(count)
    const contributions = new Map([...nodes, ...relationships, ...[...assertions.values()].flat()].map(({ id }) => [id, this.contributions.get(id)!]))
    return { nodes, relationships, assertions, verdicts, contributions }
  }

  async phrases() { return this.phrased }

  private verdictsOn = (record: Assertion | Relationship): Verdicts => {
    // Someone who evaluates twice has changed their mind, so only the last one counts.
    const verdicts = new Map<string, Evaluation>()
    for (const e of this.evaluations.get(record.id) ?? []) {
      const { author } = this.contributionOf(e)
      if (e.targetVersion === record.version && e.created >= (verdicts.get(author)?.created ?? '')) verdicts.set(author, e)
    }
    // Writing something already says that you agree with it. But you can change your mind.
    const { author } = this.contributionOf(record)
    if (verdicts.get(author)?.agrees) verdicts.delete(author)
    const agree = [...verdicts.values()].filter((e) => e.agrees).length
    return { agree, disagree: verdicts.size - agree }
  }
}
