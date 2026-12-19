// Where each page is, below the address of the site. The app, the build and the previews all go by this.

/** The start page in a language, or one question in it. */
export type Place = { lang: string; question?: string }

export const addressOf = ({ lang, question }: Place) => (question ? `${lang}/question/${question}.html` : `${lang}/`)
export function placeAt(address: string): Place | undefined {
  const [, lang, question] = address.match(/^([a-z]{2,3})\/(?:question\/([0-9a-z-]+)\.html)?$/) ?? []
  return lang ? { lang, question } : undefined
}

/** The picture of a page that tools/previews.ts takes. Only there for languages that the question itself is written in. */
export const previewOf = ({ lang, question }: Place) => `preview/${lang}/${question ?? 'start'}.jpg`
export const PREVIEW = { width: 1200, height: 630 }

/** Where the reader's choice of a language is kept, for the next time they come without one in the address. */
export const LANG = 'lang'
