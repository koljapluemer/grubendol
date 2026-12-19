// The page of each source in each language: how to find it, what it is connected to, and what names it. Plain HTML, so it needs no script.
import { addressOf, sourceAddressOf } from '../src/address.ts'
import { wordsIn } from '../src/i18n.ts'
import { ENGLISH, languagesOf, langOf, translated } from '../src/language.ts'
import { citedIn, FIND_ME, idOf, inWords, partsOf, settled, type Data, type Question, type Source } from '../src/model.ts'
import { MemoryStore } from '../src/store.ts'
import { clipped, headOf, safe } from './site.ts'

const STYLE = `body{max-width:720px;margin:0 auto;padding:32px 24px;font:15px/1.5 system-ui,sans-serif;color:#1b1c1e;background:#f7f7f5}
a{color:#5a4fb0;overflow-wrap:anywhere}h1{font-size:24px;margin:24px 0 4px}h2{font-size:16px;margin:28px 0 8px}ul{margin:0;padding:0;list-style:none}li{margin:0 0 10px}
dl{display:grid;grid-template-columns:max-content 1fr;gap:4px 16px;margin:16px 0}dt,small{color:#62656a}dd{margin:0}small{display:block;font-size:13px}`

/** The pages by their address below `site`. */
export async function sourcePages(data: Data, site?: string): Promise<Map<string, string>> {
  const originals = settled(data.records), store = new MemoryStore(data), languages = languagesOf(data)
  const sources = new Map(originals.filter((e) => e.type === 'source').map((s) => [s.key, s]))
  const related = Map.groupBy([...sources.values()].flatMap((s) => Object.entries(s.rels).map(([to, label]) => ({ from: s.key, label, to }))), (r) => r.to)
  // Only questions have an address, so that is where an assertion can be looked at.
  const shownIn = new Map<string, string[]>()
  for (const q of originals) if (q.type === 'question') for (const n of (await store.neighbourhood(q.id))!.nodes) shownIn.set(n.id, [...shownIn.get(n.id) ?? [], q.id])

  const pagesIn = (lang: string): [string, string][] => {
    const t = wordsIn(lang), top = lang === ENGLISH ? '../' : '../../'
    const entries = translated(originals, data, [lang, ENGLISH])
    const questions = new Map(entries.filter((e): e is Question => e.type === 'question').map((q) => [q.id, q]))
    const citing = Map.groupBy(entries.flatMap((e) => [...new Set(citedIn(e))].map((key) => ({ key, e }))), (c) => c.key)

    const plain = (text: string) => inWords(text, (key) => sources.get(key)!.humanReadableRef)
    /** Marks what is in another language than the page. */
    const marked = (html: string, of: string) => (of === lang ? html : `<span lang="${of}">${html}</span>`)
    const link = (key: string) => `<a href="${key}.html">${safe(sources.get(key)!.humanReadableRef)}</a>`
    const textOf = (text: string, self: string) => partsOf(text).map((part, i) => (i % 2 ? (part === self ? safe(sources.get(part)!.humanReadableRef) : link(part)) : safe(part))).join('')
    const list = (title: string, items: string[]) => (items.length ? `<h2>${safe(title)}</h2><ul>${items.map((i) => `<li>${i}</li>`).join('')}</ul>` : '')
    const found = (how: typeof FIND_ME[number], value: string) => {
      const to = how === 'doi' ? `https://doi.org/${value}` : how.endsWith('link') ? value : undefined
      return `<dt>${safe(t(`source.findMe.${how}`))}</dt><dd>${to ? `<a href="${safe(to)}" rel="noreferrer">${safe(value)}</a>` : safe(value)}</dd>`
    }
    const flag = (name: string, value?: boolean) => (value === undefined ? '' : `<dt>${safe(name)}</dt><dd>${safe(t(value ? 'source.yes' : 'source.no'))}</dd>`)
    const about = (s: Source) => {
      const texts = (citing.get(s.key) ?? []).flatMap(({ e }) => ('text' in e ? [plain(e.text).replace(/^~ /, '')] : []))
      const names = s.findMe.canonicalName ? `${s.findMe.canonicalName}. ` : ''
      return clipped(names + (texts.length ? t('source.namedInTexts', { texts: texts.join(' · ') }) : t('source.unnamed')))
    }
    const others = (key: string) => new Map([...languages.map((l): [string, string] => [l, sourceAddressOf(l, key)]), ['x-default', sourceAddressOf(ENGLISH, key)]])
    const page = (s: Source) => `<!doctype html>
<html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">${headOf({ lang, title: t('title', { text: s.humanReadableRef }), description: about(s), address: sourceAddressOf(lang, s.key), others: others(s.key) }, site)}<link rel="icon" href="data:,"><style>${STYLE}</style></head>
<body><a href="../">${safe(t('name'))}</a><h1>${safe(s.humanReadableRef)}</h1><small>[[${s.key}]]</small>
<dl>${FIND_ME.flatMap((how) => (s.findMe[how] ? [found(how, s.findMe[how])] : [])).join('')}${flag(t('source.peerReviewed'), s.isPeerReviewed)}${flag(t('source.citable'), s.isCitable)}</dl>
${list(t('source.connected'), [
      ...Object.entries(s.rels).map(([to, label]) => t('source.to', { label: marked(safe(label), ENGLISH), source: link(to) })),
      ...(related.get(s.key) ?? []).map((r) => t('source.from', { label: marked(safe(r.label), ENGLISH), source: link(r.from) })),
    ])}
${list(t('source.namedIn'), (citing.get(s.key) ?? []).map(({ e }) => {
      const at = (shownIn.get(idOf(e)) ?? []).map((id) => questions.get(id)!)
      return `${'text' in e ? marked(textOf(e.text, s.key), langOf(e)) : ''}${at.length ? `<small>${at.map((q) => `<a href="${top}${addressOf({ lang, question: q.id })}">${marked(safe(plain(q.text)), langOf(q))}</a>`).join('<br>')}</small>` : ''}`
    }))}
${list(t('source.history'), (data.history[s.key] ?? []).map((c) => `<small>${safe(c.by)}, ${c.date}: ${safe(c.message)}</small>`))}
</body></html>
`
    return [...sources].map(([key, s]) => [sourceAddressOf(lang, key), page(s)])
  }
  return new Map(languages.flatMap(pagesIn))
}
