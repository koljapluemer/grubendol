// A record's text, with the sources it names.
import { partsOf } from './model.ts'
import type { Sources } from './store.ts'

const nameOf = (key: string, sources: Sources) => sources.get(key)?.humanReadableRef ?? key

/** For places that can't hold a link, such as a button or a tooltip. */
export const inWords = (text: string, sources: Sources) => partsOf(text).map((part, i) => (i % 2 ? nameOf(part, sources) : part)).join('')

/** Each source leads to its page, in a new tab so that the graph stays as it is. */
export const Text = ({ text, sources }: { text: string; sources: Sources }) => partsOf(text).map((part, i) =>
  (i % 2 ? <a key={i} className="cited" href={`${import.meta.env.BASE_URL}source/${part}.html`} target="_blank">{nameOf(part, sources)}</a> : part))
