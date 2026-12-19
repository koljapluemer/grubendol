// The records everything is made of. README.md explains them in words, and tools/data.ts reads them from data/.
// Git keeps who wrote what, when and why, so nothing here does.

/** What can be there once and be pointed at. Globally unique and without meaning (UUIDv7). */
type Identified = { id: string }
/** `lang` is the language of the text, such as "de", and only there if that isn't English. */
type Worded = Identified & { text: string; lang?: string }
export type Question = Worded & { type: 'question' }
/** Something somebody could say, not necessarily a fact, which the "~ " at its start marks. */
export type Assertion = Worded & { type: 'assertion' }
/** The text of a question or assertion, whose `id` it has, in another language. Nothing has to have one. */
export type Translation = Identified & { type: 'translation'; lang: string; text: string }
/** Reads as a sentence: from, label, to. Only for sorting and finding the way, so no code may depend on the label's wording. */
export type Link = Identified & { type: 'link'; from: string; to: string; label: string }

/**
 * The only connections with a meaning that code may use. The list may grow slowly, but is never free text.
 * - `answers`: this is a possible answer to the question. It doesn't say that others are wrong.
 * - `implies`: if all of `from` are true, so is `to`.
 * - `contradicts`: if all of `from` are true, `to` is not.
 * - `at-most-one`: no two of `from` are true together.
 * - `at-least-one`: one or more of `from` is true.
 * `to` can also be another hyperedge, which then holds or not.
 */
export const KINDS = ['answers', 'implies', 'contradicts', 'at-most-one', 'at-least-one'] as const
export type Kind = typeof KINDS[number]
export type Hyperedge = Identified & { type: 'hyperedge'; kind: Kind; from: string[]; to?: string }

/** All that may be said about how to find a source. Add to this only if nothing here fits. */
export const FIND_ME = ['canonicalName', 'bestlink', 'freelink', 'originallink', 'archivelink', 'isbn10', 'isbn13', 'doi'] as const
/**
 * The smallest possible reference. Texts name it as [[key]], so a key never changes and is never used again for something else.
 * `rels` says how it is connected to other sources, by their key: "is a chapter in".
 * The two flags are for academic work, and are left out if nobody knows. `isCitable` is looser: Plato is citable, but not peer reviewed.
 */
export type Source = {
  type: 'source'; key: string; humanReadableRef: string; isPeerReviewed?: boolean; isCitable?: boolean
  findMe: Partial<Record<typeof FIND_ME[number], string>>; rels: Record<string, string>
}

export type Entry = Question | Assertion | Link | Hyperedge | Source
/** What is drawn as a card. */
export type Card = Question | Assertion
/** What is left of a record that turned out to be the same as another one. Whatever points at it means that one. */
export type Forward = { type: Entry['type']; id?: string; key?: string; sameAs: string }
export type Stored = Entry | Forward

/** What one person thinks of a record, from 0 to 1: how likely a hyperedge is to hold, or how far they agree with a link. */
export type Rating = { person: string; target: string; value: number }

/**
 * Where a phrase sits among all others: those that mean nearly the same have nearly the same colour. `hue` is in degrees,
 * and `strength` goes from 0 for grey to 1. How light it is drawn is up to the view, so that it works on any background.
 */
export type Color = { hue: number; strength: number }
/** A wording offered for the labels of links between the given types of card. `in` has it in other languages, but records always use `text`. */
export type Phrase = { text: string; in?: Record<string, string>; color: Color; from: Card['type'][]; to: Card['type'][] }

/** A commit that changed a record. */
export type Change = { commit: string; by: string; date: string; message: string }

export type Data = {
  records: Stored[]
  /** Oldest first, so the last one that a person gave a record counts. */
  ratings: Rating[]
  phrases: Phrase[]
  translations: Translation[]
  /** By id or key, oldest first. */
  history: Record<string, Change[]>
}

/** What a record is pointed at by. */
export const idOf = (e: Stored) => ('key' in e ? e.key! : (e as Identified).id)
export const isForward = (e: Stored): e is Forward => 'sameAs' in e

/** Everything a hyperedge connects. */
export const membersOf = (h: Hyperedge) => (h.to === undefined ? h.from : [...h.from, h.to])

/** The records that one can't be understood without. */
export const restsOn = (e: Entry): string[] =>
  e.type === 'link' ? [e.from, e.to] : e.type === 'hyperedge' ? membersOf(e) : []

export const KEY = /^[a-z0-9]+(-[a-z0-9]+)*$/
/** A text cut at the sources it names: every second part is a key. */
export const partsOf = (text: string) => text.split(/\[\[([^[\]]*)\]\]/)
/** A text with the sources it names written out. */
export const inWords = (text: string, nameOf: (key: string) => string) => partsOf(text).map((part, i) => (i % 2 ? nameOf(part) : part)).join('')
/** The keys of the sources a record names in its text. */
export const citedIn = (e: Entry): string[] => (e.type === 'question' || e.type === 'assertion' ? partsOf(e.text).filter((_, i) => i % 2) : [])

/** Where forwards end up. One that leads in a circle or nowhere is left for the check to report. */
export function forwarding(records: Stored[]) {
  const next = new Map(records.filter(isForward).map((f) => [idOf(f), f.sameAs]))
  return (id: string) => {
    for (const seen = new Set<string>(); next.has(id) && !seen.has(id); id = next.get(id)!) seen.add(id)
    return id
  }
}

/** A text with the keys of the sources it names changed. */
export const renamed = (text: string, to: (key: string) => string) => partsOf(text).map((part, i) => (i % 2 ? `[[${to(part)}]]` : part)).join('')

/** The records without forwards, with everything that pointed at one pointing at the record it is the same as. */
export function settled(records: Stored[]): Entry[] {
  const to = forwarding(records)
  return records.filter((e): e is Entry => !isForward(e)).map((e): Entry => {
    if (e.type === 'link') return { ...e, from: to(e.from), to: to(e.to) }
    if (e.type === 'hyperedge') return { ...e, from: e.from.map(to), ...(e.to && { to: to(e.to) }) }
    if (e.type === 'source') return { ...e, rels: Object.fromEntries(Object.entries(e.rels).map(([key, label]) => [to(key), label])) }
    return { ...e, text: renamed(e.text, to) }
  })
}
