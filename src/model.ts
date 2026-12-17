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
 * A false belief or weak evidence isn't withdrawn, but judged and argued against.
 */
type Withdrawable = { withdrawn?: true; sameAs?: string }

export type Question = Base & Withdrawable & { type: 'question'; text: string }
/** The text starts with "~ ", which marks it as something somebody could say, not necessarily a fact. */
export type Belief = Base & Withdrawable & { type: 'belief'; text: string }
/** `visual` names a file in src/visuals/, which draws what the source shows. */
export type Evidence = Base & Withdrawable & { type: 'evidence'; text: string; source: { title: string; url?: string }; quote?: string; visual?: string }
/** A judgement of exactly one other record, worded so that it could be made about any topic. Best taken from the phrases. */
export type Assertion = Base & Withdrawable & { type: 'assertion'; text: string; target: string }
/** Reads as a sentence: from, label, to. The label is for people, and best taken from the phrases. No code may depend on its wording.
 * It only connects questions, beliefs and evidence, so that everything it says can be drawn as a card or a line. */
export type Relationship = Base & Withdrawable & { type: 'relationship'; from: string; to: string; label: string }
/** One author's verdict on one version of an assertion or relationship, so that it never carries over to a later wording. */
export type Evaluation = Base & { type: 'evaluation'; target: string; targetVersion: number; agrees: boolean }

/**
 * Where a phrase sits among all others: those that mean nearly the same have nearly the same colour. `hue` is in degrees,
 * and `strength` goes from 0 for grey to 1. How light it is drawn is up to the view, so that it works on any background.
 */
export type Color = { hue: number; strength: number }
/** A wording offered for assertions about, or for labels between, the given types of record. */
export type Phrase = Base & Withdrawable & { type: 'phrase'; text: string; color: Color } & (
  | { use: 'assertion'; about: Target[] }
  | { use: 'label'; from: Card['type'][]; to: Card['type'][] })
/** What an assertion can be about. */
export type Target = Card['type'] | 'relationship'

/** What is drawn as a card. */
export type Card = Question | Belief | Evidence
export type Primitive = Card | Assertion
export type Entry = Primitive | Relationship | Evaluation | Phrase | Contribution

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

/**
 * Given the latest version of each record, those that a withdrawn one takes out of view with it: links to and from it, and assertions about it or about those links.
 * They aren't wrong, so they are no problem, but someone should point them at the record it is the same as, or withdraw them too.
 */
export function hiddenWith(all: Map<string, Entry>): Map<string, string> {
  const hidden = new Map<string, string>()
  const gone = (id: string) => isWithdrawn(all.get(id)) || hidden.has(id)
  for (const pass of ['relationship', 'assertion'] as const) for (const e of all.values()) {
    if (e.type !== pass || isWithdrawn(e)) continue
    const cause = (e.type === 'relationship' ? [e.from, e.to] : [e.target]).find(gone)
    if (cause) hidden.set(e.id, cause)
  }
  return hidden
}
