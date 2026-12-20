import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Data, Phrase, Question, Rating, Stored, Translation } from '../src/model.ts'
import { MemoryStore, MOST } from '../src/store.ts'
import { problemsIn } from '../src/validate.ts'

const id = (n: number) => `00000000-0000-7000-8000-${String(n).padStart(12, '0')}`
const make = (type: string, n: number, fields: object) => ({ type, id: id(n), ...fields }) as Stored
const question = (n: number, text: string) => make('question', n, { text })
const says = (n: number, text: string) => make('assertion', n, { text })
const link = (n: number, from: number, to: number) => make('link', n, { from: id(from), to: id(to), label: 'any wording' })
const edge = (n: number, kind: string, from: number[], to?: number, more: object = {}) => make('hyperedge', n, { kind, from: from.map(id), ...(to && { to: id(to) }), ...more })
const source = (key: string, more: object = {}) => ({ type: 'source', key, humanReadableRef: `The ${key}`, findMe: {}, rels: {}, ...more }) as Stored
const rate = (person: string, target: number, value: number): Rating => ({ person, target: id(target), value })
const phrase = (more: object = {}) => ({ text: 'any wording', from: ['assertion'], to: ['assertion'], color: { hue: 20, strength: 1 }, ...more }) as Phrase

const records: Stored[] = [
  question(1, 'Why is the sky blue?'), says(2, '~ air scatters blue light more'),
  source('book-1900', { findMe: { doi: '10.1/x' } }), source('chapter-1900', { rels: { 'book-1900': 'is a chapter in' } }),
  says(3, '~ sunsets are red [[book-1900]]'), question(4, 'Why are sunsets red?'),
  says(5, '~ [[book-1900]] finds that the sky is blue on every continent'), question(6, 'Why do things have colours?'),
  says(7, '~ answers only the wider question'), question(8, 'Is anyone out there?'), says(9, '~ is needed by the scattering'),
  says(10, '~ is needed by what is needed'), says(11, '~ speaks only to what is furthest out [[chapter-1900]]'), question(12, 'Is that evidence in [[book-1900]] any good?'),
  edge(20, 'answers', [2], 1), edge(21, 'implies', [3], 2), link(22, 4, 3), link(23, 5, 1), link(24, 1, 6), edge(25, 'answers', [7], 6),
  edge(26, 'implies', [2], 9), edge(27, 'contradicts', [9], 10), edge(28, 'implies', [11], 10), link(29, 12, 11),
]
const ratings = [rate('ada', 21, 0.9), rate('ben', 21, 0.1), rate('ada', 21, 0.5), rate('ben', 22, 1)]
const data: Data = { records, ratings, phrases: [phrase()], translations: [], history: { [id(2)]: [{ commit: 'abc', by: 'Ada', date: '2026-01-01', message: 'Looking out of the window' }] } }
const store = new MemoryStore(data)
const withMore = (more: Stored[], rated: Rating[] = []): Data => ({ ...data, records: [...records, ...more], ratings: [...ratings, ...rated] })
const without = (...ns: number[]) => records.filter((e) => !ns.some((n) => 'id' in e && e.id === id(n)))
const sorted = (ids: Iterable<string>) => [...ids].map((x) => Number(x.slice(-12))).sort((a, b) => a - b)
const ids = (xs: { id: string }[]) => sorted(xs.map((x) => x.id))

test('the fixture itself is valid', () => assert.deepEqual(problemsIn(data), []))

test('a neighbourhood holds what belongs to its question and nothing else', async () => {
  const hood = (await store.neighbourhood(id(1)))!
  assert.deepEqual(ids(hood.nodes), [1, 2, 3, 4, 5, 6, 9, 10, 11, 12])
  assert.deepEqual(ids(hood.joints), [20, 21, 22, 23, 24, 26, 27, 28, 29])
  assert.deepEqual(sorted(hood.evidence), [3, 5, 11])
  assert.deepEqual([...hood.sources.keys()].sort(), ['book-1900', 'chapter-1900'])
})

test('evidence stays evidence if something speaks against it, but not if it follows from something', async () => {
  const roles = async (more: Stored) => sorted((await new MemoryStore(withMore([more])).cards([id(3)])).evidence)
  assert.deepEqual(await roles(edge(90, 'contradicts', [7], 3)), [3])
  assert.deepEqual(await roles(edge(90, 'implies', [7], 3)), [])
})

test('only questions have a neighbourhood', async () => {
  assert.equal(await store.neighbourhood(id(2)), undefined)
  assert.equal(await store.neighbourhood(id(99)), undefined)
})

test('links that leave a neighbourhood are kept apart from those within it', async () => {
  assert.deepEqual(ids((await store.neighbourhood(id(1)))!.beyond), [25])
})

test('a question with too many cards starts without its evidence, and without doubts about only that', async () => {
  const studies = Array.from({ length: MOST }, (_, i) => 100 + i)
  const more = [...studies.flatMap((n) => [says(n, `~ finding ${n} [[book-1900]]`), edge(n + 100, 'implies', [n], 2)]),
    says(90, '~ a doubt about one finding'), edge(91, 'contradicts', [90], 200), says(92, '~ a doubt about a step between claims'), edge(93, 'contradicts', [92], 26)]
  assert.deepEqual(problemsIn(withMore(more)), [])
  const hood = (await new MemoryStore(withMore(more)).neighbourhood(id(1)))!
  assert.deepEqual([ids(hood.nodes), hood.evidence.size], [[1, 2, 6, 9, 10, 92], 0])
  assert.deepEqual(ids(hood.joints), [20, 24, 26, 27, 93])
  const beyond = ids(hood.beyond)
  for (const n of [21, 23, 28, 91, ...studies.map((n) => n + 100)]) assert.ok(beyond.includes(n), `${n} is still counted`)
})

test('cards come with all of their links, wherever those lead', async () => {
  const { nodes, joints } = await store.cards([id(3), id(7), id(22), id(99)])
  assert.deepEqual([ids(nodes), ids(joints)], [[3, 7], [21, 22, 25]])
})

test('the last rating of each person counts', async () => {
  const { ratings } = await store.cards([id(1), id(3)])
  assert.deepEqual([...ratings].map(([of, all]) => [...sorted([of]), all]).sort(), [[21, [0.5, 0.1]], [22, [1]]])
})

test('each record comes with the commits that changed it', async () => {
  assert.deepEqual([...(await store.cards([id(2), id(3)])).history].map(([of, all]) => [...sorted([of]), all[0].message]), [[2, 'Looking out of the window']])
})

test('phrases are found by their wording', async () => {
  assert.equal((await store.phrases()).get('any wording')?.color.hue, 20)
})

test('questions are found by any of their words, in any order, with the sources they name', async () => {
  assert.deepEqual(ids((await store.searchQuestions('BLUE sky', 10)).found), [1])
  assert.equal((await store.searchQuestions('', 2)).found.length, 2)
  assert.deepEqual([...(await store.searchQuestions('any good', 10)).sources.keys()], ['book-1900'])
})

test('the broad questions leave out links that people reject', async () => {
  assert.deepEqual((await store.entryPoints(10)).found.map((e) => [...ids([e.question]), e.beneath.length]), [[6, 1]])
  assert.deepEqual((await new MemoryStore(withMore([], [rate('ada', 24, 0.2)])).entryPoints(10)).found, [])
  assert.equal((await new MemoryStore(withMore([], [rate('ada', 24, 0.2), rate('ben', 24, 0.9)])).entryPoints(10)).found.length, 1)
})

test('a hyperedge that leads to another one floats above it, and comes with all that one needs', async () => {
  const { joints } = await new MemoryStore(withMore([edge(90, 'contradicts', [5], 26)])).cards([id(5)])
  const { onto, layer, cards } = joints.find((j) => j.id === id(90))!
  assert.deepEqual([onto, layer, cards], [id(26), 2, [5, 2, 9].map(id)])
})

test('what points at a forwarded record means the one it is the same as', async () => {
  const merged: Data = { ...data, records: [...without(2), make('assertion', 2, { sameAs: id(90) }), make('assertion', 90, { sameAs: id(91) }), says(91, '~ blue light scatters more'),
    { type: 'source', key: 'booklet', sameAs: 'book-1900' }, says(92, '~ the sea is blue [[booklet]]'), edge(93, 'implies', [92], 2)] }
  assert.deepEqual(problemsIn(merged), [])
  const { nodes, sources } = (await new MemoryStore(merged).neighbourhood(id(1)))!
  assert.ok(ids(nodes).includes(91) && !ids(nodes).includes(2))
  assert.equal(nodes.find((n) => n.id === id(92))?.text, '~ the sea is blue [[book-1900]]')
  assert.ok(sources.has('book-1900'))
  assert.equal(problemsIn({ ...merged, records: merged.records.filter((e) => !('id' in e && e.id === id(91))) }).length > 0, true, 'a forward to nowhere')
})

const german = (n: number, text: string, more: object = {}) => ({ type: 'translation', id: id(n), lang: 'de', text, ...more }) as Translation
const inGerman = (...translations: Translation[]): Data => ({ ...data, translations })

test('texts are in the first language asked for that they have, or else in their own', async () => {
  const some: Data = { ...withMore([make('question', 90, { text: 'Warum ist der Mond grau?', lang: 'de' })]), translations: [german(1, 'Warum ist der Himmel blau?'), german(3, '~ laut [[book-1900]] sind Sonnenuntergänge rot')] }
  const shown = async (...wanted: string[]) => (await new MemoryStore(some, wanted).cards([id(1), id(2), id(90)])).nodes.map((n) => [n.text, n.lang ?? 'en'])
  const [sky, air, moon] = [['Why is the sky blue?', 'en'], ['~ air scatters blue light more', 'en'], ['Warum ist der Mond grau?', 'de']]
  assert.deepEqual(await shown('de'), [['Warum ist der Himmel blau?', 'de'], air, moon])
  assert.deepEqual(await shown('fr', 'en'), [sky, air, moon])
  assert.deepEqual(await shown(), [sky, air, moon])
  const hood = (await new MemoryStore(some, ['de']).neighbourhood(id(1)))!
  assert.deepEqual([ids(hood.nodes), sorted(hood.evidence)], [[1, 2, 3, 4, 5, 6, 9, 10, 11, 12], [3, 5, 11]], 'the graph is the same')
})

test('questions are found in the language shown and in the original', async () => {
  const found = async (text: string, ...wanted: string[]) => ids((await new MemoryStore(inGerman(german(1, 'Warum ist der Himmel blau?')), wanted).searchQuestions(text, 10)).found as Question[])
  assert.deepEqual([await found('himmel', 'de'), await found('sky', 'de'), await found('himmel', 'en')], [[1], [1], []])
})

test('broken translations are reported, but missing ones never are', () => {
  const wrong = (...all: Translation[]) => problemsIn(inGerman(...all)).length
  assert.equal(wrong(german(1, 'Warum ist der Himmel blau?'), german(3, '~ laut [[book-1900]] sind Sonnenuntergänge rot')), 0)
  assert.equal(wrong(german(1, 'なぜ空は青いのか？', { lang: 'ja' })), 0)
  assert.equal(wrong(german(1, 'Der Himmel ist blau')), 1)
  assert.equal(wrong(german(2, 'Luft streut blaues Licht stärker')), 1)
  assert.equal(wrong(german(3, '~ Sonnenuntergänge sind rot')), 1, 'the source is missing')
  assert.equal(wrong(german(1, 'Why?', { lang: 'en' })), 1, 'the original is in English')
  assert.equal(wrong(german(1, 'Warum?'), german(1, 'Wieso?')), 1)
  assert.equal(wrong(german(99, 'Warum?')), 1)
  assert.equal(wrong(german(20, '~ x')), 1, 'a hyperedge has no text')
  assert.equal(wrong(german(1, 'Warum?', { by: 'ada' })), 1)
  assert.equal(problemsIn({ ...withMore([make('question', 90, { text: 'Warum ist der Himmel blau?', lang: 'de' })]), translations: [german(1, 'Warum ist der Himmel blau?')] }).length, 1, 'the same question, added in German')
  assert.deepEqual([broken(make('assertion', 90, { text: '~ x', lang: 'de' })), broken(make('assertion', 90, { text: '~ x', lang: 'en' })), broken(make('assertion', 90, { text: '~ x', lang: 'German' }))], [0, 1, 1])
})

const broken = (...more: Stored[]) => problemsIn(withMore(more)).length

test('broken records are reported', () => {
  assert.equal(broken(question(90, 'Not a question')), 1)
  assert.equal(broken(says(90, 'looks like a fact')), 1)
  assert.equal(broken(says(90, '~ x')), 0)
  assert.equal(broken(says(90, '~ Air scatters  blue light more')), 1, 'the same twice, however it is spaced')
  assert.equal(broken(make('assertion', 90, { text: '~ x', topic: 'y' })), 1)
  assert.equal(broken(make('assertion', 90, {})), 1)
  assert.equal(broken(says(2, '~ the same id twice')), 1)
  assert.equal(broken(says(90, '~ x [[missing]]')), 1)
  assert.equal(broken(says(90, '~ x [[book-1900]')), 1)
  assert.equal(broken(link(90, 2, 99)), 1)
  assert.equal(broken(link(90, 3, 21)), 1, 'only hyperedges lead to a hyperedge')
  assert.equal(broken(link(90, 4, 3)), 1, 'the same link twice')
  assert.equal(broken(link(90, 3, 4)), 0, 'the other way round says something else')
  assert.equal(broken(make('assertion', 90, { sameAs: id(1) })), 1, 'never the same as a question')
  assert.equal(broken(make('assertion', 90, { sameAs: id(90) })), 1)
})

test('broken phrases are reported', () => {
  const wrong = (more: object) => problemsIn({ ...data, phrases: [phrase(), phrase({ text: 'x', ...more })] }).length
  assert.deepEqual([wrong({}), wrong({ to: ['link'] }), wrong({ color: { hue: 360, strength: 0 } }), wrong({ text: 'any wording' })], [0, 1, 1, 1])
  assert.equal(wrong({ about: ['assertion'] }), 1)
  assert.deepEqual([wrong({ in: { de: 'irgendein Wortlaut' } }), wrong({ in: { de: '' } }), wrong({ in: { en: 'y' } })], [0, 1, 1])
})

test('hyperedges are checked against what their kind can connect', () => {
  assert.equal(broken(edge(90, 'implies', [2, 3], 7)), 0)
  assert.equal(broken(edge(90, 'contradicts', [3], 26)), 0, 'a rule holds or not')
  assert.equal(broken(edge(90, 'implies', [3], 1)), 1, 'a question is neither true nor false')
  assert.equal(broken(edge(90, 'implies', [1], 2)), 1)
  assert.equal(broken(edge(90, 'causes', [3], 2)), 1, 'the kinds are never free text')
  assert.equal(broken(edge(90, 'implies', [3], 3)), 1)
  assert.equal(broken(edge(90, 'implies', [3], 7, { weight: 0.5 })), 1, 'how likely it is to hold is a rating')
  assert.equal(broken(edge(90, 'answers', [3, 5], 1)), 1, 'each answer has its own')
  assert.equal(broken(edge(90, 'at-most-one', [2, 7, 9])), 0)
  assert.equal(broken(edge(90, 'at-most-one', [2])), 1)
  assert.equal(broken(edge(90, 'at-least-one', [2, 7], 9)), 1)
  assert.equal(broken(edge(90, 'at-least-one', [2, 7]), edge(91, 'at-least-one', [7, 2])), 1, 'the same one twice, in another order')
  assert.equal(broken(edge(90, 'contradicts', [3], 91), edge(91, 'contradicts', [5], 90)), 1, 'rules about each other in a circle')
})

test('sources only hold what is defined for them', () => {
  const found = (findMe: object) => broken(source('x', { findMe }))
  assert.deepEqual([found({}), found({ canonicalName: 'A', bestlink: 'https://example.org' }), found({ publisher: 'A' }), found({ bestlink: 'example.org' }), found({ doi: 'https://doi.org/10.1/y' })], [0, 0, 1, 1, 1])
  assert.deepEqual([found({ isbn13: '9780306406157' }), found({ isbn13: '9780306406158' }), found({ isbn10: '0306406152' }), found({ isbn10: '0-306-40615-2' })], [0, 1, 0, 1])
  const rels = (rels: object) => broken(source('x', { rels }))
  assert.deepEqual([rels({ 'book-1900': 'is a newer edition of' }), rels({ missing: 'cites' }), rels({ x: 'is' }), rels({ 'book-1900': '' })], [0, 1, 1, 1])
  assert.equal(broken(source('Book 1900')), 1)
  assert.deepEqual([true, false, 'yes'].map((isCitable) => broken(source('x', { isCitable, isPeerReviewed: false }))), [0, 0, 1])
})

test('a source is only there once, whichever of its addresses is used', () => {
  const twice = (a: object, b: object = { doi: '10.1/X' }) => broken(source('x', { findMe: a }), source('y', { findMe: b }))
  assert.equal(broken(source('x', { findMe: { bestlink: 'https://doi.org/10.1/X' } })), 1)
  assert.equal(broken(source('x', { humanReadableRef: 'The Book-1900' })), 1, 'readers could not tell them apart')
  assert.equal(twice({ freelink: 'https://arxiv.org/pdf/2307.12008v2.pdf' }, { doi: '10.48550/arXiv.2307.12008' }), 1)
  assert.equal(twice({ freelink: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC123/' }, { bestlink: 'https://www.ncbi.nlm.nih.gov/pmc/articles/PMC123' }), 1)
  assert.equal(twice({ bestlink: 'http://www.example.org/a/' }, { archivelink: 'https://example.org/a#b' }), 1)
  assert.equal(twice({ bestlink: 'https://youtu.be/rfThQfHUMOg?si=a1' }, { freelink: 'https://www.youtube.com/watch?t=5&v=rfThQfHUMOg' }), 1)
  assert.equal(twice({ bestlink: 'https://www.youtube.com/watch?v=rfThQfHUMOg' }, { bestlink: 'https://www.youtube.com/watch?v=rfThQfHUMOG' }), 0)
  assert.equal(twice({ isbn10: '0306406152' }, { isbn13: '9780306406157' }), 1)
  assert.equal(twice({ bestlink: 'https://example.org/a' }, { bestlink: 'https://example.org/b' }), 0)
})

test('ratings are checked', () => {
  const wrong = (...rated: Rating[]) => problemsIn(withMore([], rated)).length
  assert.deepEqual([21, 22].map((n) => wrong(rate('ada', n, 0.2))), [0, 0])
  assert.deepEqual([1, 2, 20, 99].map((n) => wrong(rate('ada', n, 0.2))), [1, 1, 1, 1])
  assert.deepEqual([wrong(rate('ada', 21, 1.5)), wrong(rate('Ada', 21, 1))], [1, 1])
})
