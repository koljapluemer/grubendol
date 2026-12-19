// What the app may ask for. Every answer is about one record's surroundings, so a database can
// give it from a few index lookups, however many records there are in total.
import { addTo } from './collect.ts'
import { broadQuestions, type EntryPoint } from './entry.ts'
import { citedIn, forwarding, idOf, membersOf, phraseKey, settled, type Assertion, type Card, type Change, type Data, type Entry, type Hyperedge, type Link, type Phrase, type Question, type Source } from './model.ts'
import { isRejected } from './rated.ts'
import { weigh, type Range } from './weigh.ts'

/** A link or hyperedge as it is drawn. */
export type Joint = {
  id: string
  record: Link | Hyperedge
  from: string[]
  /** The cards it leads to. Empty for the kinds that only hold their members together. */
  to: string[]
  /** The joint that it leads to, if that isn't a card. Its cards are among `cards`, so that it is there whenever this one is. */
  onto?: string
  /** All cards it needs. */
  cards: string[]
  /** 0 is on the ground with the cards, and each hyperedge about another one floats above that. */
  layer: number
}

/** The sources that some texts name, by key. */
export type Sources = Map<string, Source>

/** Cards with what connects them to each other or to others, and what people say about all of those. */
export type Surroundings = {
  nodes: Card[]
  joints: Joint[]
  sources: Sources
  /** The assertions that are only there as evidence: they name a source, and neither answer a question nor follow from anything. Something may still speak against them. */
  evidence: Set<string>
  /** The assertions about each card, link and hyperedge, and about those assertions. What has none is left out. */
  about: Map<string, Assertion[]>
  /** What each person gives a record, for those that anyone rated. */
  ratings: Map<string, number[]>
  /** How likely each assertion is. Missing if too much hangs together to work it out. */
  ranges: Map<string, Range>
  /** The commits that changed each of all these, oldest first. */
  history: Map<string, Change[]>
}

/** A question, its answers, whatever leads to them through other assertions, and the questions linked to all that. */
export type Neighbourhood = Surroundings & {
  question: Question
  /** What connects these nodes to others that don't belong here. */
  beyond: Joint[]
}

/** With the sources that the texts of what was found name. */
export type Found<T> = { found: T[]; sources: Sources }

export interface Store {
  /** Where to start: the broad questions, by the links that people who rated them don't reject. Unlike the rest, this is about all records, so a database would keep it up to date as links are added. */
  entryPoints(limit: number): Promise<Found<EntryPoint>>
  searchQuestions(text: string, limit: number): Promise<Found<Question>>
  neighbourhood(questionId: string): Promise<Neighbourhood | undefined>
  /** The cards with these ids and all that connects them, wherever that leads. */
  cards(ids: string[]): Promise<Surroundings>
  /** All phrases by `phraseKey`. */
  phrases(): Promise<Map<string, Phrase>>
}

/** Holds all records in memory. Stands in for a server for as long as there are few of them. */
export class MemoryStore implements Store {
  private entries: Map<string, Entry>
  private jointsOf = new Map<string, Joint[]>()
  private concluded = new Set<string>()
  private about = new Map<string, Assertion[]>()
  /** By record, then by person. */
  private rated = new Map<string, Map<string, number>>()
  private phrased: Map<string, Phrase>
  private history: Data['history']
  private ranges?: Map<string, Range>

  constructor({ records, ratings, phrases, history }: Data) {
    this.entries = new Map(settled(records).map((e) => [idOf(e), e]))
    this.phrased = new Map(phrases.map((p) => [phraseKey(p.use, p.text), p]))
    this.history = history
    const end = forwarding(records)
    for (const { person, target, value } of ratings) this.rated.set(end(target), (this.rated.get(end(target)) ?? new Map()).set(person, value))
    for (const e of this.entries.values()) {
      if (e.type === 'assertion' && e.about) addTo(this.about, e.about, e)
      if (e.type === 'hyperedge') for (const id of e.kind === 'answers' ? e.from : e.kind === 'implies' ? [e.to!] : []) this.concluded.add(id)
      if (e.type === 'link' || e.type === 'hyperedge') { const j = this.drawn(e); for (const card of j.cards) addTo(this.jointsOf, card, j) }
    }
  }

  /** How a link or hyperedge is drawn. What a hyperedge leads to may itself lead to another, but `npm run check` makes sure that this ends. */
  private drawn(e: Link | Hyperedge): Joint {
    const joint = (from: string[], to: string[], layer: number): Joint => ({ id: e.id, record: e, from, to, layer, cards: [...new Set([...from, ...to])] })
    if (e.type === 'link') return joint([e.from], [e.to], 0)
    const target = e.to ? this.entries.get(e.to) : undefined
    if (target?.type !== 'hyperedge') return joint(e.from, e.to ? [e.to] : [], e.kind === 'answers' ? 0 : 1)
    const below = this.drawn(target)
    return { ...joint(e.from, [], below.layer + 1), onto: below.id, cards: [...new Set([...e.from, ...below.cards])] }
  }

  private node = (id: string) => this.entries.get(id) as Card
  private around = (id: string) => this.jointsOf.get(id) ?? []
  private linkedTo = (id: string) => [...new Set(this.around(id).flatMap((j) => j.cards))].filter((other) => other !== id).map(this.node)
  private isEvidence = (id: string) => this.node(id).type === 'assertion' && citedIn(this.node(id)).length > 0 && !this.concluded.has(id)
  private ratingsOf = (e: Entry): number[] => [...this.rated.get(idOf(e))?.values() ?? []]
  private sourcesIn = (texts: Entry[]): Sources => new Map(texts.flatMap(citedIn).map((key) => [key, this.entries.get(key) as Source]))

  async entryPoints(limit: number) {
    const all = [...this.entries.values()]
    // One link in the wrong direction would make a narrow question look broad, so those that people reject don't count.
    const links = all.filter((e) => e.type === 'link').filter((l) => !isRejected(this.ratingsOf(l)))
    const found = broadQuestions(all.filter((e) => e.type === 'question'), links).slice(0, limit)
    return { found, sources: this.sourcesIn(found.flatMap((e) => [e.question, ...e.under])) }
  }

  async searchQuestions(text: string, limit: number) {
    const words = text.toLowerCase().split(/\s+/).filter(Boolean)
    const found: Question[] = []
    for (const e of this.entries.values()) {
      if (found.length >= limit) break
      if (e.type === 'question' && words.every((w) => e.text.toLowerCase().includes(w))) found.push(e)
    }
    return { found, sources: this.sourcesIn(found) }
  }

  async neighbourhood(questionId: string): Promise<Neighbourhood | undefined> {
    const question = this.entries.get(questionId)
    if (question?.type !== 'question') return undefined
    const nodes = new Map<string, Card>([[question.id, question]])
    const take = (found: Card[]) => found.filter((n) => !nodes.has(n.id) && nodes.set(n.id, n))

    // Assertions lead on to what speaks for or against them, which is often another assertion. Evidence and other questions end the way,
    // and so does an assertion that answers another question: what leads to it is shown with that question.
    const isOpen = (n: Card) => n.type === 'assertion' && !this.isEvidence(n.id)
    const leadsOn = (n: Card) => this.linkedTo(n.id).every((m) => m.type !== 'question' || m.id === question.id)
    let ring = take(this.linkedTo(question.id))
    const reached = [...ring]
    for (let first = true; ring.length; first = false) {
      reached.push(...(ring = take(ring.filter((n) => isOpen(n) && (first || leadsOn(n))).flatMap((b) => this.linkedTo(b.id)))))
    }
    take(reached.filter((n) => n.type === 'assertion' && !isOpen(n)).flatMap((n) => this.linkedTo(n.id)).filter((n) => n.type === 'question'))

    const all = this.jointsOfAll(nodes.keys())
    const within = (j: Joint) => j.cards.every((id) => nodes.has(id))
    return { question, ...this.surrounding([...nodes.values()], all.filter(within)), beyond: all.filter((j) => !within(j)) }
  }

  async cards(ids: string[]) {
    const nodes = ids.map(this.node).filter((n) => n && ['question', 'assertion'].includes(n.type))
    return this.surrounding(nodes, this.jointsOfAll(nodes.map((n) => n.id)))
  }

  private jointsOfAll = (ids: Iterable<string>) => [...new Set([...ids].flatMap(this.around))]

  private surrounding(nodes: Card[], joints: Joint[]): Surroundings {
    const seen = new Map<string, Entry>(), about = new Map<string, Assertion[]>()
    const look = (e: Entry) => {
      seen.set(idOf(e), e)
      const found = this.about.get(idOf(e))
      // Assertions about a record can have others about them in turn.
      if (found) { about.set(idOf(e), found); found.forEach(look) }
    }
    for (const e of [...nodes, ...joints.map((j) => j.record)]) look(e)
    const ranges = this.ranges ??= this.weighAll()
    const having = <T>(valueOf: (e: Entry) => T | undefined) => new Map([...seen].flatMap(([id, e]): [string, T][] => { const value = valueOf(e); return value ? [[id, value]] : [] }))
    return {
      nodes, joints, about, sources: this.sourcesIn([...seen.values()]), evidence: new Set(nodes.map((n) => n.id).filter(this.isEvidence)),
      ratings: having((e) => { const given = this.ratingsOf(e); return given.length ? given : undefined }),
      ranges: new Map(nodes.flatMap((n): [string, Range][] => (ranges.has(n.id) ? [[n.id, ranges.get(n.id)!]] : []))),
      history: having((e) => this.history[idOf(e)]),
    }
  }

  /** About all records, like the entry points, so that an assertion has the same range wherever it shows. A database would work it out again as records come in. */
  private weighAll() {
    const all = [...this.entries.values()], hyperedges = all.filter((e) => e.type === 'hyperedge')
    const used = new Set(hyperedges.flatMap(membersOf))
    // An assertion about a record only counts once a hyperedge says what follows from it.
    return weigh({ assertions: all.filter((e) => e.type === 'assertion').filter((e) => !e.about || used.has(e.id)), hyperedges, ratings: this.ratingsOf })
  }

  async phrases() { return this.phrased }
}
