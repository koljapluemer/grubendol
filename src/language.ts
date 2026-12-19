// Which language a text is shown in. A record is complete in one language, and a missing translation is never a mistake:
// whoever reads it then gets the next best language, and the page says which.
import { forwarding, renamed, type Data, type Entry, type Kind } from './model.ts'

export const ENGLISH = 'en'
/** Records only say their language if it isn't English. */
export const langOf = (e: { lang?: string }) => e.lang ?? ENGLISH

/** All that some text is written in, English first. */
export const languagesOf = ({ records, translations }: Pick<Data, 'records' | 'translations'>) =>
  [...new Set([ENGLISH, ...[...records.flatMap((e) => ('lang' in e && e.lang ? [e.lang] : [])), ...translations.map((t) => t.lang)].sort()])]

/** Gives questions and assertions the text in the first of `wanted` that they have, or else their original one, and the language it is in. */
export function translated(entries: Entry[], { records, translations }: Pick<Data, 'records' | 'translations'>, wanted: string[]): Entry[] {
  if (!wanted.length) return entries
  const to = forwarding(records), others = Map.groupBy(translations, (t) => t.id)
  return entries.map((e) => {
    if (e.type !== 'question' && e.type !== 'assertion') return e
    const texts = new Map([...(others.get(e.id) ?? []).map((t): [string, string] => [t.lang, renamed(t.text, to)]), [langOf(e), e.text]])
    const lang = wanted.find((l) => texts.has(l)) ?? langOf(e)
    return { ...e, lang, text: texts.get(lang)! }
  })
}

/** The kinds of hyperedges as they are written on the graph. They belong to the code, so their translations do as well. */
const KIND_WORDS: Record<string, Record<Kind, string>> = {
  en: { answers: 'answers', implies: 'implies', contradicts: 'contradicts', 'at-most-one': 'at most one', 'at-least-one': 'at least one' },
  de: { answers: 'beantwortet', implies: 'impliziert', contradicts: 'widerspricht', 'at-most-one': 'höchstens eins', 'at-least-one': 'mindestens eins' },
}
export const kindIn = (lang: string, kind: Kind) => (KIND_WORDS[lang] ?? KIND_WORDS[ENGLISH])[kind]

export const NAME = 'Belief graph'
export const titled = (text: string) => `${text} – ${NAME}`

/** What search engines and link previews say about the pages. */
type Words = { about: string; answers: (count: number) => string; unanswered: string }
const WORDS: Record<string, Words> = {
  en: {
    about: 'What people know, believe and dispute, as a graph: questions, their possible answers, and what speaks for and against each.',
    answers: (n) => (n === 1 ? 'One possible answer' : `${n} possible answers`),
    unanswered: 'This question has no answer yet. See which other questions and claims it is connected to.',
  },
  de: {
    about: 'Was Menschen wissen, glauben und bestreiten, als Graph: Fragen, ihre möglichen Antworten und was für und gegen jede spricht.',
    answers: (n) => (n === 1 ? 'Eine mögliche Antwort' : `${n} mögliche Antworten`),
    unanswered: 'Diese Frage hat noch keine Antwort. Sieh dir an, mit welchen anderen Fragen und Behauptungen sie zusammenhängt.',
  },
}
export const wordsIn = (lang: string) => WORDS[lang] ?? WORDS[ENGLISH]
