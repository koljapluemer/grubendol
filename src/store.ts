// What the app may ask for. Every answer is about one record's surroundings, so a database can
// give it from a few index lookups, however many records there are in total.
import { addTo } from './collect.ts'
import { broadQuestions, type EntryPoint } from './entry.ts'
import { hiddenWith, isWithdrawn, latestOf, membersOf, phraseKey, type Assertion, type Card, type Contribution, type Entry, type Evaluation, type Hyperedge, type Link, type Phrase, type Question, type Source } from './model.ts'
import { weigh, type Range } from './weigh.ts'

export type Verdicts = { agree: number; disagree: number }

/**
 * A link or hyperedge as it is drawn. "answers" gives one for each answer, with the question. `states` gives none, because it shows as
 * the source on its card. A hyperedge about a source, or about what a source states, leads to the cards that rest on that.
 */
export type Joint = {
  /** The record's id, except for "answers", where the answer's id comes after it. */
  id: string
  record: Link | Hyperedge
  from: string[]
  /** The cards it leads to. Empty for the kinds that only hold their members together. */
  to: string[]
  /** The joint that it judges, if that is drawn by itself. Its cards are among `cards`, so that it is there whenever this one is. */
  onto?: string
  /** All cards it needs. */
  cards: string[]
  /** 0 is on the ground with the cards, and each hyperedge about another one floats above that. */
  layer: number
}
/** What a source says, and where. */
export type Stated = { record: Hyperedge; source: Source }

/** Cards with what connects them to each other or to others, and how people judge all of those. */
export type Surroundings = {
  nodes: Card[]
  joints: Joint[]
  /** The sources behind each assertion that has any. */
  stated: Map<string, Stated[]>
  /** The assertions that are only there as evidence: a source states them, and they neither answer a question nor follow from anything. */
  evidence: Set<string>
  /** The judgements of each card, link, hyperedge and source, and of those judgements. What has none is left out. */
  judgements: Map<string, Assertion[]>
  /** How many besides the author agree with each judgement and link. Those nobody evaluated are left out. */
  verdicts: Map<string, Verdicts>
  /** What each person gives a hyperedge, its author first. */
  weights: Map<string, number[]>
  /** How likely each assertion is. Missing if too much hangs together to work it out. */
  ranges: Map<string, Range>
  /** What each of all these came from and was edited in, oldest first. */
  contributions: Map<string, Contribution[]>
}

/** A question, its answers, whatever leads to them through other assertions, and the questions linked to all that. */
export type Neighbourhood = Surroundings & {
  question: Question
  /** What connects these nodes to others that don't belong here. */
  beyond: Joint[]
}

export interface Store {
  /** Where to start: the broad questions, by the links that most who evaluated them accept. Unlike the rest, this is about all records, so a database would keep it up to date as links are added. */
  entryPoints(limit: number): Promise<EntryPoint[]>
  searchQuestions(text: string, limit: number): Promise<Question[]>
  neighbourhood(questionId: string): Promise<Neighbourhood | undefined>
  /** The cards with these ids and all that connects them, wherever that leads. */
  cards(ids: string[]): Promise<Surroundings>
  /** All phrases by `phraseKey`, also under their earlier wordings. */
  phrases(): Promise<Map<string, Phrase>>
}

/** Holds all records in memory. Stands in for a server for as long as there are few of them. */
export class MemoryStore implements Store {
  private latest: Map<string, Entry>
  private jointsOf = new Map<string, Joint[]>()
  private statedOf = new Map<string, Stated[]>()
  private concluded = new Set<string>()
  private about = new Map<string, Assertion[]>()
  private evaluations = new Map<string, Evaluation[]>()
  private contributions = new Map<string, Contribution[]>()
  private phrased = new Map<string, Phrase>()
  private ranges?: Map<string, Range>

  constructor(entries: Entry[]) {
    this.latest = latestOf(entries)
    for (const e of entries) if (e.type === 'phrase' && !isWithdrawn(this.latest.get(e.id))) this.phrased.set(phraseKey(e.use, e.text), this.latest.get(e.id) as Phrase)
    for (const e of entries.toSorted((a, b) => a.version - b.version)) if (e.type !== 'contribution') {
      const before = this.contributions.get(e.id) ?? [], from = this.contributionOf(e)
      if (!before.includes(from)) this.contributions.set(e.id, [...before, from])
    }
    // Withdrawn records leave the view, and take what rests on them along. Their history stays in the records.
    const hidden = hiddenWith(this.latest)
    for (const [id, e] of this.latest) if (e.type !== 'contribution' && (isWithdrawn(e) || hidden.has(id))) this.latest.delete(id)
    const bySource = new Map<string, string[]>()
    for (const e of this.latest.values()) {
      if (e.type === 'assertion' && e.about) addTo(this.about, e.about, e)
      if (e.type === 'evaluation') addTo(this.evaluations, e.target, e)
      if (e.type === 'hyperedge' && e.kind === 'states') {
        addTo(this.statedOf, e.to!, { record: e, source: this.latest.get(e.from[0]) as Source })
        addTo(bySource, e.from[0], e.to!)
      } else if (e.type === 'hyperedge') for (const id of e.kind === 'answers' ? e.from : e.to ? [e.to] : []) this.concluded.add(id)
    }
    for (const e of this.latest.values()) if (e.type === 'link' || (e.type === 'hyperedge' && e.kind !== 'states')) for (const j of this.drawn(e, bySource)) {
      for (const card of j.cards) addTo(this.jointsOf, card, j)
    }
  }

  /** How a link or hyperedge is drawn. What a hyperedge judges may itself judge another, but `npm run check` makes sure that this ends. */
  private drawn(e: Link | Hyperedge, bySource: Map<string, string[]>): Joint[] {
    const joint = (from: string[], to: string[], layer: number, more: Partial<Joint> = {}): Joint => ({ id: e.id, record: e, from, to, layer, cards: [...new Set([...from, ...to])], ...more })
    if (e.type === 'link') return [joint([e.from], [e.to], 0)]
    if (e.kind === 'answers') return e.from.map((answer) => joint([answer], [e.to!], 0, { id: `${e.id} ${answer}` }))
    const target = e.to ? this.latest.get(e.to) : undefined
    // A source that nothing here rests on any more has no card to lead to.
    if (target?.type === 'source') return [joint(e.from, (bySource.get(target.id) ?? []).filter((id) => !e.from.includes(id)), 2)]
    if (target?.type !== 'hyperedge') return [joint(e.from, e.to ? [e.to] : [], 1)]
    if (target.kind === 'states') return [joint(e.from, target.to === e.from[0] ? [] : [target.to!], 2)]
    const below = this.drawn(target, bySource)
    const cards = [...new Set([...e.from, ...below.flatMap((j) => j.cards)])]
    return [joint(e.from, [], Math.max(1, below[0].layer) + 1, { onto: below[0].id, cards })]
  }

  private contributionOf = (e: Exclude<Entry, Contribution>) => this.latest.get(e.contribution) as Contribution
  private node = (id: string) => this.latest.get(id) as Card
  private around = (id: string) => this.jointsOf.get(id) ?? []
  private linkedTo = (id: string) => [...new Set(this.around(id).flatMap((j) => j.cards))].filter((other) => other !== id).map(this.node)
  private isEvidence = (id: string) => this.statedOf.has(id) && !this.concluded.has(id)

  async entryPoints(limit: number) {
    const all = [...this.latest.values()]
    // One link in the wrong direction would make a narrow question look broad, so those that most people reject don't count.
    const accepted = (r: Link) => { const { agree, disagree } = this.verdictsOn(r); return disagree <= agree }
    return broadQuestions(all.filter((e) => e.type === 'question'), all.filter((e) => e.type === 'link').filter(accepted)).slice(0, limit)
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

    // Claims lead on to what speaks for or against them, which is often another claim. Evidence and other questions end the way,
    // and so does a claim that answers another question: what leads to it is shown with that question.
    const isClaim = (n: Card) => n.type === 'assertion' && !this.isEvidence(n.id)
    const leadsOn = (n: Card) => this.linkedTo(n.id).every((m) => m.type !== 'question' || m.id === question.id)
    let ring = take(this.linkedTo(question.id))
    const reached = [...ring]
    for (let first = true; ring.length; first = false) {
      reached.push(...(ring = take(ring.filter((n) => isClaim(n) && (first || leadsOn(n))).flatMap((b) => this.linkedTo(b.id)))))
    }
    take(reached.filter((n) => n.type === 'assertion' && !isClaim(n)).flatMap((n) => this.linkedTo(n.id)).filter((n) => n.type === 'question'))

    const all = this.jointsOfAll(nodes.keys())
    const within = (j: Joint) => j.cards.every((id) => nodes.has(id))
    return { question, ...this.judged([...nodes.values()], all.filter(within)), beyond: all.filter((j) => !within(j)) }
  }

  async cards(ids: string[]) {
    const nodes = ids.map(this.node).filter((n) => n && ['question', 'assertion'].includes(n.type))
    return this.judged(nodes, this.jointsOfAll(nodes.map((n) => n.id)))
  }

  private jointsOfAll = (ids: Iterable<string>) => [...new Set([...ids].flatMap(this.around))]

  private judged(nodes: Card[], joints: Joint[]): Surroundings {
    const judgements = new Map<string, Assertion[]>(), verdicts = new Map<string, Verdicts>(), weights = new Map<string, number[]>()
    const contributions = new Map<string, Contribution[]>()
    const stated = new Map(nodes.flatMap((n): [string, Stated[]][] => (this.statedOf.has(n.id) ? [[n.id, this.statedOf.get(n.id)!]] : [])))
    const look = (e: Entry) => {
      if (contributions.has(e.id)) return
      contributions.set(e.id, this.contributions.get(e.id)!)
      if (e.type === 'link' || (e.type === 'assertion' && e.about)) {
        const found = this.verdictsOn(e)
        if (found.agree + found.disagree) verdicts.set(e.id, found)
      }
      if (e.type === 'hyperedge' && e.weight !== undefined) weights.set(e.id, this.weightsOf(e))
      const about = this.about.get(e.id)
      // Judgements can be judged in turn.
      if (about) { judgements.set(e.id, about); about.forEach(look) }
    }
    for (const e of [...nodes, ...joints.map((j) => j.record), ...[...stated.values()].flat().flatMap((s) => [s.record, s.source])]) look(e)
    const all = this.ranges ??= this.weighAll()
    const ranges = new Map(nodes.flatMap((n): [string, Range][] => (all.has(n.id) ? [[n.id, all.get(n.id)!]] : [])))
    return { nodes, joints, stated, evidence: new Set(nodes.map((n) => n.id).filter(this.isEvidence)), judgements, verdicts, weights, ranges, contributions }
  }

  /** About all records, like the entry points, so that a claim has the same range wherever it shows. A database would work it out again as records come in. */
  private weighAll() {
    const all = [...this.latest.values()], hyperedges = all.filter((e) => e.type === 'hyperedge')
    const used = new Set(hyperedges.flatMap(membersOf))
    return weigh({
      // A judgement only counts once a hyperedge says what follows from it.
      assertions: all.filter((e) => e.type === 'assertion').filter((e) => !e.about || used.has(e.id)),
      sources: all.filter((e) => e.type === 'source'), hyperedges, weights: this.weightsOf,
    })
  }

  async phrases() { return this.phrased }

  /** Each person's evaluation of the latest version. Someone who evaluates twice has changed their mind, so only the last one counts. */
  private latestBy(record: Entry) {
    const found = new Map<string, Evaluation>()
    for (const e of this.evaluations.get(record.id) ?? []) {
      const { author } = this.contributionOf(e)
      if (e.targetVersion === record.version && e.created >= (found.get(author)?.created ?? '')) found.set(author, e)
    }
    return found
  }

  private verdictsOn = (record: Assertion | Link): Verdicts => {
    const verdicts = this.latestBy(record)
    // Writing something already says that you agree with it. But you can change your mind.
    const { author } = this.contributionOf(record)
    if (verdicts.get(author)?.agrees) verdicts.delete(author)
    const agree = [...verdicts.values()].filter((e) => e.agrees).length
    return { agree, disagree: verdicts.size - agree }
  }

  private weightsOf = (h: Hyperedge): number[] => {
    const given = this.latestBy(h), { author } = this.contributionOf(h)
    const own = given.get(author)?.weight ?? h.weight!
    given.delete(author)
    return [own, ...[...given.values()].map((e) => e.weight!)]
  }
}
