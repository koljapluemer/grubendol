// The site's own words, in each language that has a file in locales/. What the records say is translated in language.ts instead.
import { createInstance } from 'i18next'
import { ENGLISH } from './language.ts'
import de from './locales/de.json' with { type: 'json' }
import en from './locales/en.json' with { type: 'json' }

declare module 'i18next' {
  interface CustomTypeOptions { resources: { translation: typeof en } }
}

export const LOCALES = { en, de } satisfies Record<string, typeof en>

const i18n = createInstance()
void i18n.init({
  resources: Object.fromEntries(Object.entries(LOCALES).map(([lang, translation]) => [lang, { translation }])),
  lng: ENGLISH, fallbackLng: ENGLISH, initAsync: false,
  // React and `safe` in tools/site.ts escape what goes into a page.
  interpolation: { escapeValue: false },
})

/** For components, which get it from a provider. */
export const i18nIn = (lang: string) => i18n.cloneInstance({ lng: lang })
/** For everything that isn't a component. A language that the site has no words in gets the English ones. */
export const wordsIn = (lang: string) => i18n.getFixedT(lang)
