// A record's text, with the sources it names, and its language if that isn't the one asked for.
import { useTranslation } from 'react-i18next'
import { sourceAddressOf } from './address.ts'
import { langOf } from './language.ts'
import { inWords, partsOf, type Card } from './model.ts'
import type { Sources } from './store.ts'

/** What a language is called in another one, or in itself. */
export const nameOfLang = (lang: string, within = lang) => new Intl.DisplayNames([within], { type: 'language' }).of(lang) ?? lang

type Shown = { card: Card; sources: Sources }
const nameOf = (key: string, sources: Sources) => sources.get(key)?.humanReadableRef ?? key

/** Says which language a text is in if it isn't there in the one asked for. */
function Tag({ card }: { card: Card }) {
  const { t, i18n: { language: wanted } } = useTranslation(), lang = langOf(card)
  return lang !== wanted && <span className="lang" lang={wanted} title={t('onlyIn', { language: nameOfLang(lang, wanted) })}>{lang}</span>
}

/** Only the words, such as for the title of the page. */
export const plain = ({ card, sources }: Shown) => inWords(card.text, (key) => nameOf(key, sources))

/** For places that can't hold a link, such as a button. */
export const InWords = ({ card, sources }: Shown) =>
  <span lang={langOf(card)}>{plain({ card, sources })}<Tag card={card} /></span>

/** Each source leads to its page, in a new tab so that the graph stays as it is. */
export function Text({ card, sources }: Shown) {
  const { i18n: { language } } = useTranslation()
  return <span lang={langOf(card)}>{partsOf(card.text).map((part, i) =>
    (i % 2 ? <a key={i} className="cited" href={import.meta.env.BASE_URL + sourceAddressOf(language, part)} target="_blank">{nameOf(part, sources)}</a> : part))}<Tag card={card} /></span>
}
