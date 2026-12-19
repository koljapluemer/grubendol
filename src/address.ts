// Where each page is, below the address of the site. The app, the build and the previews all go by this.
import { ENGLISH } from './language.ts'

/** The start page in a language, or one question in it. */
export type Place = { lang: string; question?: string }

export const addressOf = ({ lang, question }: Place) => (question ? `${lang}/question/${question}.html` : `${lang}/`)
export function placeAt(address: string): Place | undefined {
  const [, lang, question] = address.match(/^([a-z]{2,3})\/(?:question\/([0-9a-z-]+)\.html)?$/) ?? []
  return lang ? { lang, question } : undefined
}

/** The page of a source. The English one has no language in its address, as it was there before the others. */
export const sourceAddressOf = (lang: string, key: string) => `${lang === ENGLISH ? '' : `${lang}/`}source/${key}.html`

/** The picture of a page that tools/previews.ts takes. Only there for languages that the question itself is written in. */
export const previewOf = ({ lang, question }: Place) => `preview/${lang}/${question ?? 'start'}.jpg`
export const PREVIEW = { width: 1200, height: 630 }

/** Where the reader's choice of a language is kept, for the next time they come without one in the address. */
export const LANG = 'lang'
