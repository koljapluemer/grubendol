import { test } from 'node:test'
import assert from 'node:assert/strict'
import { addressOf, placeAt } from '../src/address.ts'
import type { Data } from '../src/model.ts'
import { clipped, filled, siteOf } from './site.ts'

const id = (n: number) => `00000000-0000-7000-8000-${String(n).padStart(12, '0')}`
const data: Data = {
  records: [
    { type: 'question', id: id(1), text: 'Is "<b>" in [[book]] safe?' }, { type: 'question', id: id(2), text: 'Why?' },
    { type: 'assertion', id: id(3), text: '~ it is, for $& and more' }, { type: 'hyperedge', id: id(4), kind: 'answers', from: [id(3)], to: id(1) },
    { type: 'link', id: id(5), from: id(2), to: id(1), label: 'is part of' },
    { type: 'source', key: 'book', humanReadableRef: 'Ada & Ben', findMe: {}, rels: {} },
  ],
  translations: [{ type: 'translation', id: id(1), lang: 'de', text: 'Ist [[book]] sicher?' }], ratings: [], phrases: [], history: {},
}
const SITE = 'https://example.org/graph/'
const site = siteOf(data, SITE)
const headAt = async (lang: string, n: number, of = site) => (await of.pageOf({ lang, question: id(n) }))!.head

test('an address leads back to its page', () => {
  for (const place of [{ lang: 'de', question: undefined }, { lang: 'en', question: id(1) }]) assert.deepEqual(placeAt(addressOf(place)), place)
  for (const other of ['', 'source/book.html', 'en', 'assets/x.js', 'en/question/', 'preview/en/start.jpg']) assert.equal(placeAt(other), undefined)
})

test('a question\'s page says what it is about, in its language', async () => {
  const en = await headAt('en', 1), de = await headAt('de', 1)
  assert.ok(en.includes('<title>Is &#34;&#60;b&#62;&#34; in Ada &#38; Ben safe? – Belief graph</title>'))
  assert.ok(en.includes('name="description" content="One possible answer: it is, for $&#38; and more"'))
  assert.ok(de.includes('<title>Ist Ada &#38; Ben sicher? – Belief graph</title>') && de.includes('content="Eine mögliche Antwort: '))
  assert.ok(de.includes(`rel="canonical" href="${SITE}de/question/${id(1)}.html"`))
  assert.ok(de.includes(`property="og:image" content="${SITE}preview/de/${id(1)}.jpg"`))
  for (const [lang, at] of [['en', 'en'], ['de', 'de'], ['x-default', 'en']]) assert.ok(de.includes(`hreflang="${lang}" href="${SITE}${at}/question/${id(1)}.html"`))
})

test('a question without a translation names its original as the real page', async () => {
  const head = await headAt('de', 2)
  assert.ok(head.includes(`rel="canonical" href="${SITE}en/question/${id(2)}.html"`) && head.includes(`preview/en/${id(2)}.jpg`) && !head.includes('hreflang="de"'))
  assert.deepEqual(site.previews.map(addressOf).sort(), [addressOf({ lang: 'de' }), addressOf({ lang: 'de', question: id(1) }), ...[undefined, id(1), id(2)].map((question) => addressOf({ lang: 'en', question }))].sort())
  const map = site.sitemap(['source/book.html'])
  assert.ok(map.includes(`<loc>${SITE}source/book.html</loc>`) && !map.includes(`de/question/${id(2)}`))
})

test('what needs a full address is left out without one', async () => {
  assert.doesNotMatch(await headAt('en', 1, siteOf(data)), /canonical|hreflang|og:image|og:url|undefined/)
})

test('a page is filled in as it is, and unknown ones are not made up', async () => {
  const html = filled('<html lang="en"><title>x</title><div id="app"></div></html>', (await site.pageOf({ lang: 'de', question: id(1) }))!)
  assert.ok(html.startsWith('<html lang="de"><title>Ist') && html.includes('<li>it is, for $&#38; and more</li>') && html.includes(`<a href="../question/${id(2)}.html" lang="en">Why?</a>`))
  assert.equal(await site.pageOf({ lang: 'de', question: id(3) }), undefined)
  assert.equal(await site.pageOf({ lang: 'fr' }), undefined)
})

test('descriptions are cut between words', () => {
  assert.equal(clipped('one two three', 9), 'one two…')
  assert.equal(clipped('one two', 9), 'one two')
})
