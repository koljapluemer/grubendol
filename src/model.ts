// The records everything is made of. README.md explains them in words.
// Records never change: an edit adds the next version under the same id.

type Identified = {
  /** Globally unique and without meaning (UUIDv7). */
  id: string
  version: number
  /** ISO 8601. */
  created: string
}
/** Records that were added together, by whom and how that came about. `author` is a GitHub login in lower case.
 * `context` is for people, and no code may depend on its wording. */
export type Contribution = Identified & { type: 'contribution'; author: string; context: string }
/** `contribution` is the id of the one that this version came with. So who worked on a record follows from its versions. */
type Base = Identified & { contribution: string }
/**
 * A record that doesn't belong in the graph at all, and that no next version could fix, is withdrawn by a version that repeats it
 * with `withdrawn: true`. A version without it brings it back. `sameAs` names the record it duplicates, which stays.
 * A false assertion or a weak source isn't withdrawn, but judged and argued against.
 */
type Withdrawable = { withdrawn?: true; sameAs?: string }

/** The smallest possible reference. `ids` are DOIs, arXiv, PubMed or PMC numbers, or web addresses. Whatever else there is to say about a source is an assertion about it. */
export type Source = Base & Withdrawable & { type: 'source'; title: string; ids: string[] }
export type Question = Base & Withdrawable & { type: 'question'; text: string }
/** Something somebody could say, not necessarily a fact, which the "~ " at its start marks. With `about`, it judges that one record. */
export type Assertion = Base & Withdrawable & { type: 'assertion'; text: string; about?: string }
/** Reads as a sentence: from, label, to. Only for sorting and finding the way, so no code may depend on the label's wording. */
export type Link = Base & Withdrawable & { type: 'link'; from: string; to: string; label: string }

/**
 * The only connections with a meaning that code may use. The list may grow slowly, but is never free text.
 * - `states`: if the source is sound, the assertion is true. Holds what the source says in its own words, or shows.
 * - `answers`: these are possible answers to the question. It doesn't say that they exclude each other.
 * - `implies`: if all of `from` are true, so is `to`.
 * - `contradicts`: if all of `from` are true, `to` is not.
 * - `at-most-one`: no two of `from` are true together.
 * - `at-least-one`: one or more of `from` is true.
 * `to` can also be a source, which is then sound or not, or another hyperedge, which then holds or not.
 */
export const KINDS = ['states', 'answers', 'implies', 'contradicts', 'at-most-one', 'at-least-one'] as const
export type Kind = typeof KINDS[number]
/** `weight` is how likely the rule is to hold, from 0 to 1, as its author sees it. Others give theirs in an evaluation. */
export type Hyperedge = Base & Withdrawable & {
  type: 'hyperedge'; kind: Kind; from: string[]; to?: string; weight?: number
  /** Only for `states`. `where` is the place in the source, and `visual` names a file in src/visuals/, which draws what the source shows. */
  where?: string; quote?: string; visual?: string
}
/** One author's verdict on one version of a record, so that it never carries over to a later wording: whether they agree with
 * a link or a judgement, or the weight they give a hyperedge. */
export type Evaluation = Base & { type: 'evaluation'; target: string; targetVersion: number; agrees?: boolean; weight?: number }

/**
 * Where a phrase sits among all others: those that mean nearly the same have nearly the same colour. `hue` is in degrees,
 * and `strength` goes from 0 for grey to 1. How light it is drawn is up to the view, so that it works on any background.
 */
export type Color = { hue: number; strength: number }
/** A wording offered for assertions about, or for labels between, the given types of record. */
export type Phrase = Base & Withdrawable & { type: 'phrase'; text: string; color: Color } & (
  | { use: 'assertion'; about: Target[] }
  | { use: 'label'; from: Card['type'][]; to: Card['type'][] })

/** What is drawn as a card. */
export type Card = Question | Assertion
/** What an assertion can be about. */
export type Target = 'source' | 'question' | 'assertion' | 'link' | 'hyperedge'
export type Entry = Source | Question | Assertion | Link | Hyperedge | Evaluation | Phrase | Contribution

/** Everything a hyperedge connects. */
export const membersOf = (h: Hyperedge) => (h.to === undefined ? h.from : [...h.from, h.to])

/** What a phrase is found by. */
export const phraseKey = (use: Phrase['use'], text: string) => `${use} ${text}`

/** Whether the latest version of a record withdraws it. */
export const isWithdrawn = (e: Entry | undefined) => !!e && 'withdrawn' in e && e.withdrawn === true

/** One record per line. */
export const parseEntries = (jsonl: string) => jsonl.split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l) as Entry)

/** The latest version of each record, by id. */
export function latestOf(entries: Iterable<Entry>): Map<string, Entry> {
  const latest = new Map<string, Entry>()
  for (const e of entries) if (e.version > (latest.get(e.id)?.version ?? 0)) latest.set(e.id, e)
  return latest
}

/** The records that one can't be understood without. */
export const restsOn = (e: Entry): string[] =>
  e.type === 'link' ? [e.from, e.to] : e.type === 'hyperedge' ? membersOf(e) : e.type === 'assertion' && e.about ? [e.about] : []

/**
 * Given the latest version of each record, those that a withdrawn one takes out of view with it: what connects it, what judges it, and what builds on those.
 * They aren't wrong, so they are no problem, but someone should point them at the record it is the same as, or withdraw them too.
 */
export function hiddenWith(all: Map<string, Entry>): Map<string, string> {
  const hidden = new Map<string, string>()
  const gone = (id: string) => isWithdrawn(all.get(id)) || hidden.has(id)
  for (let changed = true; changed;) {
    changed = false
    for (const e of all.values()) {
      if (isWithdrawn(e) || hidden.has(e.id)) continue
      const cause = restsOn(e).find(gone)
      if (cause) { hidden.set(e.id, cause); changed = true }
    }
  }
  return hidden
}
