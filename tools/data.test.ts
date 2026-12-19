import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import type { Data, Stored, Translation } from '../src/model.ts'
import { pathOf, readData, written } from './data.ts'
import { sourcePages } from './pages.ts'

const question: Stored = { type: 'question', id: '00000000-0000-7000-8000-00000000abcd', text: 'Is <this> in [[book-1900]] safe?' }
const book: Stored = { type: 'source', key: 'book-1900', humanReadableRef: 'Ada & Ben (1900)', isPeerReviewed: false, findMe: { doi: '10.1/x' }, rels: {} }
const chapter: Stored = { type: 'source', key: 'chapter-1900', humanReadableRef: 'Ben (1900)', findMe: {}, rels: { 'book-1900': 'is a chapter in' } }

function read(files: Record<string, string>) {
  const dir = mkdtempSync(join(tmpdir(), 'graph-'))
  try {
    for (const [file, text] of Object.entries(files)) { mkdirSync(dirname(join(dir, file)), { recursive: true }); writeFileSync(join(dir, file), text) }
    return readData(dir)
  } finally { rmSync(dir, { recursive: true }) }
}

test('each record has one place, spread by the end of its id', () => {
  assert.deepEqual([question, book].map(pathOf), ['questions/ab/cd/00000000-0000-7000-8000-00000000abcd.json', 'sources/bo/book-1900.json'])
})

test('records, phrases and each person\'s ratings are read, with the latest ratings last', () => {
  const found = read({
    [pathOf(question)]: written(question), [pathOf(book)]: written(book), 'phrases.jsonl': '{"text":"x"}\n',
    'ratings/ada/2026-02.jsonl': '{"target":"a","value":1}\n', 'ratings/ada/2026-01.jsonl': '{"target":"a","value":0}\n{"target":"b","value":0}\n',
  })
  assert.deepEqual([found.problems, found.records.length, found.phrases.length], [[], 2, 1])
  assert.deepEqual(found.ratings.map((r) => [r.person, r.target, r.value]), [['ada', 'a', 0], ['ada', 'b', 0], ['ada', 'a', 1]])
})

test('translations are read apart from the records, each in the folder of its language', () => {
  const german: Translation = { type: 'translation', id: '00000000-0000-7000-8000-00000000abcd', lang: 'de', text: 'Ist das sicher?' }
  assert.equal(pathOf(german), 'translations/de/ab/cd/00000000-0000-7000-8000-00000000abcd.json')
  const found = read({ [pathOf(german)]: written(german) })
  assert.deepEqual([found.problems, found.records, found.translations], [[], [], [german]])
  assert.equal(read({ [pathOf({ ...german, lang: 'fr' })]: written(german) }).problems.length, 1)
})

test('files in the wrong place, written in another way or without a record are reported', () => {
  assert.equal(read({ 'questions/x.json': written(question) }).problems.length, 1)
  assert.equal(read({ [pathOf(question)]: JSON.stringify(question) }).problems.length, 1)
  assert.equal(read({ 'notes.txt': 'hello' }).problems.length, 1)
  assert.equal(read({ 'x.json': '{"type":"todo"}' }).problems.length, 1)
})

test('a source\'s page shows what it is connected to, in both directions, and what names it', async () => {
  const data: Data = { records: [question, book, chapter], ratings: [], phrases: [], translations: [], history: {} }
  const pages = await sourcePages(data)
  const [one, other] = [pages.get('source/book-1900.html')!, pages.get('source/chapter-1900.html')!]
  assert.ok(one.includes('<dt>Peer reviewed</dt><dd>No</dd>') && !one.includes('Citable') && !other.includes('Peer reviewed'))
  assert.match(one, /<h1>Ada &#38; Ben \(1900\)<\/h1>/)
  assert.match(one, /<a href="chapter-1900\.html">Ben \(1900\)<\/a> is a chapter in this/)
  assert.match(other, /This is a chapter in <a href="book-1900\.html">/)
  assert.match(one, /Is &#60;this&#62; in Ada &#38; Ben \(1900\) safe\?/)
  assert.match(one, /href="https:\/\/doi\.org\/10\.1\/x"/)
})

test('a source has a page in each language, which says so and leads to questions in that language', async () => {
  const translation = { type: 'translation' as const, id: question.id, lang: 'de', text: 'Ist das in [[book-1900]] sicher?' }
  const pages = await sourcePages({ records: [question, book, chapter], ratings: [], phrases: [], translations: [translation], history: {} }, 'https://example.org/')
  const de = pages.get('de/source/book-1900.html')!
  assert.ok(pages.has('source/book-1900.html') && de.includes('<html lang="de">') && de.includes('<dt>Peer-reviewt</dt><dd>Nein</dd>'))
  assert.ok(de.includes(`<a href="../../de/question/${question.id}.html">Ist das in Ada &#38; Ben (1900) sicher?</a>`))
  assert.ok(de.includes('<span lang="en">is a chapter in</span> diese Quelle'))
  assert.ok(de.includes('hreflang="en" href="https://example.org/source/book-1900.html"'))
})
