// The page of each source: how to find it, what it is connected to, and what names it. Plain HTML, so it needs no script.
import { addressOf } from '../src/address.ts'
import { langOf, NAME, titled } from '../src/language.ts'
import { citedIn, FIND_ME, idOf, inWords, partsOf, settled, type Data, type Entry, type Source } from '../src/model.ts'
import { MemoryStore } from '../src/store.ts'
import { clipped, headOf, safe } from './site.ts'

const NAMES: Record<typeof FIND_ME[number], string> = {
  canonicalName: 'Full name', bestlink: 'Best link', freelink: 'Free to read', originallink: 'Original', archivelink: 'Archived', isbn10: 'ISBN-10', isbn13: 'ISBN-13', doi: 'DOI',
}
const STYLE = `body{max-width:720px;margin:0 auto;padding:32px 24px;font:15px/1.5 system-ui,sans-serif;color:#1b1c1e;background:#f7f7f5}
a{color:#5a4fb0;overflow-wrap:anywhere}h1{font-size:24px;margin:24px 0 4px}h2{font-size:16px;margin:28px 0 8px}ul{margin:0;padding:0;list-style:none}li{margin:0 0 10px}
dl{display:grid;grid-template-columns:max-content 1fr;gap:4px 16px;margin:16px 0}dt,small{color:#62656a}dd{margin:0}small{display:block;font-size:13px}`

/** The pages by their address below `site`. */
export async function sourcePages(data: Data, site?: string): Promise<Map<string, string>> {
  const entries = settled(data.records), store = new MemoryStore(data)
  const sources = new Map(entries.filter((e) => e.type === 'source').map((s) => [s.key, s]))
  const citing = Map.groupBy(entries.flatMap((e) => [...new Set(citedIn(e))].map((key) => ({ key, e }))), (c) => c.key)
  const related = Map.groupBy([...sources.values()].flatMap((s) => Object.entries(s.rels).map(([to, label]) => ({ from: s.key, label, to }))), (r) => r.to)
  const questions = entries.filter((e) => e.type === 'question')
  // Only questions have an address, so that is where an assertion can be looked at.
  const shownIn = new Map<string, Entry[]>()
  for (const q of questions) for (const n of (await store.neighbourhood(q.id))!.nodes) shownIn.set(n.id, [...shownIn.get(n.id) ?? [], q])

  const plain = (text: string) => inWords(text, (key) => sources.get(key)!.humanReadableRef)
  const link = (key: string) => `<a href="${key}.html">${safe(sources.get(key)!.humanReadableRef)}</a>`
  const textOf = (text: string, self: string) => partsOf(text).map((part, i) => (i % 2 ? (part === self ? safe(sources.get(part)!.humanReadableRef) : link(part)) : safe(part))).join('')
  const list = (title: string, items: string[]) => (items.length ? `<h2>${title}</h2><ul>${items.map((i) => `<li>${i}</li>`).join('')}</ul>` : '')
  const found = (how: typeof FIND_ME[number], value: string) => {
    const to = how === 'doi' ? `https://doi.org/${value}` : how.endsWith('link') ? value : undefined
    return `<dt>${NAMES[how]}</dt><dd>${to ? `<a href="${safe(to)}" rel="noreferrer">${safe(value)}</a>` : safe(value)}</dd>`
  }
  const flag = (name: string, value?: boolean) => (value === undefined ? '' : `<dt>${name}</dt><dd>${value ? 'Yes' : 'No'}</dd>`)
  const addressFor = (key: string) => `source/${key}.html`
  const about = (s: Source) => {
    const texts = (citing.get(s.key) ?? []).flatMap(({ e }) => ('text' in e ? [plain(e.text).replace(/^~ /, '')] : []))
    const names = s.findMe.canonicalName ? `${s.findMe.canonicalName}. ` : ''
    return clipped(`${names}${texts.length ? `Named in: ${texts.join(' · ')}` : `A source in the ${NAME}.`}`)
  }
  const page = (s: Source) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">${headOf({ title: titled(s.humanReadableRef), description: about(s), address: addressFor(s.key) }, site)}<link rel="icon" href="data:,"><style>${STYLE}</style></head>
<body><a href="../">${NAME}</a><h1>${safe(s.humanReadableRef)}</h1><small>[[${s.key}]]</small>
<dl>${FIND_ME.flatMap((how) => (s.findMe[how] ? [found(how, s.findMe[how])] : [])).join('')}${flag('Peer reviewed', s.isPeerReviewed)}${flag('Citable in academic work', s.isCitable)}</dl>
${list('Connected to', [...Object.entries(s.rels).map(([to, label]) => `This ${safe(label)} ${link(to)}`), ...(related.get(s.key) ?? []).map((r) => `${link(r.from)} ${safe(r.label)} this`)])}
${list('Named in', (citing.get(s.key) ?? []).map(({ e }) => {
    const at = (shownIn.get(idOf(e)) ?? []) as typeof questions
    return `${'text' in e ? textOf(e.text, s.key) : ''}${at.length ? `<small>${at.map((q) => `<a href="../${addressOf({ lang: langOf(q), question: q.id })}">${safe(plain(q.text))}</a>`).join('<br>')}</small>` : ''}`
  }))}
${list('History', (data.history[s.key] ?? []).map((c) => `<small>${safe(c.by)}, ${c.date}: ${safe(c.message)}</small>`))}
</body></html>
`
  return new Map([...sources].map(([key, s]) => [addressFor(key), page(s)]))
}
