// What search engines, link previews and people without scripts get to see of each page, and where all pages are listed.
import { addressOf, LANG, PREVIEW, previewOf, type Place } from '../src/address.ts'
import { wordsIn } from '../src/i18n.ts'
import { ENGLISH, languagesOf, langOf } from '../src/language.ts'
import { inWords, settled, type Card, type Data, type Question } from '../src/model.ts'
import { MemoryStore, type Sources } from '../src/store.ts'

export const safe = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

/** As much of a text as fits a description, cut between words. */
export const clipped = (text: string, most = 200) => (text.length <= most ? text : `${text.slice(0, most).replace(/[\s,;:·]+\S*$/, '')}…`)

type About = {
  lang: string
  title: string
  description: string
  /** Where the page is, below `site`. The same content elsewhere is named here as well. */
  address: string
  image?: string
  /** The same page in other languages, by language. */
  others?: Map<string, string>
}

/** The tags about a page. Those that need a full address are left out if nobody said where the site will be. */
export function headOf({ lang, title, description, address, image, others = new Map() }: About, site?: string) {
  const meta = (name: string, content: string | number) => `<meta ${name.startsWith('og:') ? 'property' : 'name'}="${name}" content="${safe(String(content))}">`
  const link = (rel: string, to: string, more = '') => `<link rel="${rel}"${more} href="${safe(site + to)}">`
  return [
    `<title>${safe(title)}</title>`, meta('description', description),
    meta('og:site_name', wordsIn(lang)('name')), meta('og:type', 'website'), meta('og:title', title), meta('og:description', description),
    ...(site ? [
      link('canonical', address), meta('og:url', site + address),
      ...[...others].map(([lang, to]) => link('alternate', to, ` hreflang="${lang}"`)),
      ...(image ? [meta('og:image', site + image), meta('og:image:width', PREVIEW.width), meta('og:image:height', PREVIEW.height), meta('og:image:alt', title)] : []),
    ] : []),
    meta('twitter:card', image && site ? 'summary_large_image' : 'summary'),
  ].join('\n    ')
}

export type Page = { lang: string; head: string; body: string }

/** All that is said about the pages of a site at `site`, such as "https://example.org/graph/". */
export function siteOf(data: Data, site?: string) {
  const languages = languagesOf(data), questions = settled(data.records).filter((e) => e.type === 'question')
  const stores = new Map(languages.map((lang) => [lang, new MemoryStore(data, [lang, ENGLISH])]))
  const written = new Map(questions.map((q) => [q.id, new Set([langOf(q)])]))
  for (const t of data.translations) written.get(t.id)?.add(t.lang)

  const places: Place[] = languages.flatMap((lang) => [{ lang }, ...questions.map((q) => ({ lang, question: q.id }))])
  /** The languages that a page is really there in. A question without a translation is the same page as the original. */
  const inLanguages = (question?: string) => languages.filter((l) => !question || written.get(question)!.has(l))
  const othersOf = (question?: string) => {
    const there = inLanguages(question), found = new Map(there.map((lang) => [lang, addressOf({ lang, question })]))
    return found.set('x-default', question ? found.get(ENGLISH) ?? found.get(there[0])! : '')
  }
  const text = (card: Card, sources: Sources) => inWords(card.text, (key) => sources.get(key)?.humanReadableRef ?? key).replace(/^~ /, '')
  const list = (items: string[]) => (items.length ? `<ul>${items.map((i) => `<li>${i}</li>`).join('')}</ul>` : '')

  async function pageOf({ lang, question }: Place): Promise<Page | undefined> {
    const store = stores.get(lang), t = wordsIn(lang)
    if (!store) return
    const up = question ? '../' : ''
    const link = (q: Question, sources: Sources) => `<a href="${up}question/${q.id}.html" lang="${langOf(q)}">${safe(text(q, sources))}</a>`
    if (!question) {
      const { found, sources } = await store.searchQuestions('', Infinity)
      const head = headOf({ lang, title: t('name'), description: t('about'), address: addressOf({ lang }), image: previewOf({ lang }), others: othersOf() }, site)
      return { lang, head, body: `<h1>${safe(t('name'))}</h1><p>${safe(t('about'))}</p>${list(found.map((q) => link(q, sources)))}` }
    }
    const hood = await store.neighbourhood(question)
    if (!hood) return
    const { sources, ranges, nodes } = hood, byId = new Map(nodes.map((n) => [n.id, n]))
    const likely = (id: string) => { const r = ranges.get(id); return r ? (r.low + r.high) / 2 : 0 }
    const answers = hood.joints.filter(({ record: r }) => r.type === 'hyperedge' && r.kind === 'answers' && r.to === question)
      .map((j) => j.from[0]).sort((a, b) => likely(b) - likely(a)).map((id) => text(byId.get(id)!, sources))
    const shown = langOf(hood.question), inShown = wordsIn(shown), name = text(hood.question, sources)
    const head = headOf({
      lang: shown, title: inShown('title', { text: name }),
      description: clipped(answers.length ? inShown('answers', { count: answers.length, answers: answers.join(' · ') }) : inShown('unanswered')),
      address: addressOf({ lang: shown, question }), image: previewOf({ lang: shown, question }), others: othersOf(question),
    }, site)
    const related = nodes.filter((n) => n.type === 'question' && n.id !== question) as Question[]
    return { lang, head, body: `<a href="../">${safe(t('name'))}</a><h1 lang="${shown}">${safe(name)}</h1>${list(answers.map(safe))}${list(related.map((q) => link(q, sources)))}` }
  }

  /** Leads on to the start page in the language that the reader chose before or that their browser asks for. */
  const root = () => `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    ${headOf({ lang: ENGLISH, title: wordsIn(ENGLISH)('name'), description: wordsIn(ENGLISH)('about'), address: '', image: previewOf({ lang: ENGLISH }), others: othersOf() }, site)}
    <link rel="icon" href="data:,">
    <script>
      const all = ${JSON.stringify(languages)}, asked = navigator.languages.map((l) => l.split('-')[0].toLowerCase())
      location.replace([localStorage.getItem('${LANG}'), ...asked, '${ENGLISH}'].find((l) => all.includes(l)) + '/')
    </script>
  </head>
  <body><noscript>${list(languages.map((l) => `<a href="${l}/" lang="${l}">${safe(wordsIn(l)('about'))}</a>`))}</noscript></body>
</html>
`

  /** Every page that isn't the same as another one, with its other languages. Only with full addresses, as the format demands. */
  const sitemap = (more: string[]) => {
    const entry = (address: string, others = new Map<string, string>()) =>
      `<url><loc>${safe(site + address)}</loc>${[...others].map(([l, to]) => `<xhtml:link rel="alternate" hreflang="${l}" href="${safe(site + to)}"/>`).join('')}</url>`
    const real = places.filter((p) => inLanguages(p.question).includes(p.lang))
    return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${[...real.map((p) => entry(addressOf(p), othersOf(p.question))), ...more.map((a) => entry(a))].join('\n')}
</urlset>
`
  }
  const previews = places.filter((p) => inLanguages(p.question).includes(p.lang))
  return { places, previews, pageOf, root, sitemap }
}

/** index.html with what belongs to one page. Scripts replace nothing of it, they only add the graph. */
export const filled = (html: string, { lang, head, body }: Page) => html
  .replace(/<html lang="[^"]*">/, () => `<html lang="${lang}">`)
  .replace(/<title>.*<\/title>/, () => head)
  .replace('<div id="app"></div>', () => `<div id="app"></div>\n    <noscript>${body}</noscript>`)
