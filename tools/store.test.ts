import { test } from 'node:test'
import assert from 'node:assert/strict'
import { hiddenWith, latestOf, phraseKey, type Entry } from '../src/model.ts'
import { MemoryStore } from '../src/store.ts'
import { identifier } from '../src/source.ts'
import { problemsIn } from '../src/validate.ts'

const id = (n: number) => `00000000-0000-7000-8000-${String(n).padStart(12, '0')}`
const make = (type: Entry['type'], n: number, fields: object, base: object = {}) =>
  ({ type, id: id(n), version: 1, ...(type !== 'contribution' && { contribution: id(100) }), created: '2026-01-01', ...fields, ...base }) as Entry
const link = (n: number, from: number, to: number) => make('link', n, { from: id(from), to: id(to), label: 'any wording' })
const edge = (n: number, kind: string, from: number[], to?: number, more: object = {}, base: object = {}) =>
  make('hyperedge', n, { kind, from: from.map(id), ...(to && { to: id(to) }), ...(kind !== 'answers' && { weight: 0.5 }), ...more }, base)

const entries: Entry[] = [
  make('contribution', 100, { author: 'ada', context: 'Looking out of the window' }),
  make('contribution', 101, { author: 'ada', context: 'Going over the wording' }),
  make('contribution', 102, { author: 'ben', context: 'Doubting everything' }),
  make('question', 1, { text: 'Why is the sky blue?' }),
  make('assertion', 2, { text: '~ air scatters blue light more' }),
  make('source', 50, { title: 'A book', ids: ['https://doi.org/10.1/x'] }),
  make('assertion', 3, { text: '~ sunsets are red' }),
  make('question', 4, { text: 'Why are sunsets red?' }),
  make('assertion', 5, { text: '~ the sky is blue on every continent' }),
  make('question', 6, { text: 'Why do things have colours?' }),
  make('assertion', 7, { text: '~ answers only the wider question' }),
  make('question', 8, { text: 'Is anyone out there?' }),
  make('assertion', 9, { text: '~ is needed by the scattering claim' }),
  make('assertion', 10, { text: '~ is needed by the claim that is needed' }),
  make('assertion', 11, { text: '~ speaks only to the claim furthest out' }),
  make('question', 12, { text: 'Is that evidence any good?' }),
  edge(30, 'states', [50], 3, { quote: 'red' }), edge(31, 'states', [50], 5), edge(32, 'states', [50], 11),
  edge(20, 'answers', [2], 1), edge(21, 'implies', [3], 2), link(22, 4, 3), link(23, 5, 1), link(24, 1, 6), edge(25, 'answers', [7], 6),
  edge(26, 'implies', [2], 9), edge(27, 'contradicts', [9], 10), edge(28, 'implies', [11], 10), link(29, 12, 11),
  make('assertion', 40, { text: '~ too strong', about: id(21) }),
  make('assertion', 42, { text: '~ first wording', about: id(1) }),
  make('assertion', 42, { text: '~ second wording', about: id(1) }, { version: 2, contribution: id(101) }),
  make('evaluation', 60, { target: id(42), targetVersion: 1, agrees: true }),
  make('evaluation', 61, { target: id(42), targetVersion: 2, agrees: true }),
  make('evaluation', 62, { target: id(42), targetVersion: 2, agrees: false }, { created: '2026-01-02' }),
  make('evaluation', 63, { target: id(42), targetVersion: 2, agrees: true }, { contribution: id(102) }),
  make('evaluation', 64, { target: id(21), targetVersion: 1, weight: 0.1 }, { contribution: id(102) }),
  make('phrase', 80, { use: 'label', text: 'old wording', from: ['assertion'], to: ['assertion'], color: { hue: 10, strength: 1 } }),
  make('phrase', 80, { use: 'label', text: 'any wording', from: ['assertion'], to: ['assertion'], color: { hue: 20, strength: 1 } }, { version: 2 }),
]
const store = new MemoryStore(entries)
const sorted = (xs: Iterable<{ id: string }>) => [...xs].map((x) => Number(x.id.slice(-12))).sort((a, b) => a - b)

const records = (joints: { record: { id: string } }[]) => sorted(joints.map((j) => j.record))

test('the fixture itself is valid', () => assert.deepEqual(problemsIn(entries), []))

test('a neighbourhood holds what belongs to its question and nothing else', async () => {
  const hood = (await store.neighbourhood(id(1)))!
  assert.deepEqual(sorted(hood.nodes), [1, 2, 3, 4, 5, 6, 9, 10, 11, 12])
  assert.deepEqual(records(hood.joints), [20, 21, 22, 23, 24, 26, 27, 28, 29])
  assert.deepEqual(sorted([...hood.evidence].map((id) => ({ id }))), [3, 5, 11])
  assert.deepEqual([...hood.judgements].map(([about, all]) => [about, all.length]), [[id(1), 1], [id(21), 1]])
})

test('only questions have a neighbourhood', async () => {
  assert.equal(await store.neighbourhood(id(2)), undefined)
  assert.equal(await store.neighbourhood(id(99)), undefined)
})

test('links that leave a neighbourhood are kept apart from those within it', async () => {
  assert.deepEqual(records((await store.neighbourhood(id(1)))!.beyond), [25])
})

test('cards come with all of their links, wherever those lead, and with how those are judged', async () => {
  const { nodes, joints, judgements, weights, stated } = await store.cards([id(3), id(7), id(60), id(99)])
  assert.deepEqual([sorted(nodes), records(joints)], [[3, 7], [21, 22, 25]])
  assert.deepEqual(judgements.get(id(21))!.map((a) => a.text), ['~ too strong'])
  assert.deepEqual(weights.get(id(21)), [0.5, 0.1], 'the author first, then everyone else')
  assert.deepEqual(stated.get(id(3))!.map((s) => [s.source.title, s.record.quote]), [['A book', 'red']])
})

test('the latest version wins, and evaluations of earlier ones do not count', async () => {
  const { judgements, verdicts } = await store.cards([id(1)])
  assert.deepEqual(judgements.get(id(1))!.map((a) => a.text), ['~ second wording'])
  // Ada agreed, then changed their mind. Ben agrees.
  assert.deepEqual(verdicts.get(id(42)), { agree: 1, disagree: 1 })
})

test('agreeing with your own wording does not count, whichever contribution it is in', async () => {
  const judged = async (contribution: number) => (await new MemoryStore([...entries,
    make('evaluation', 90, { target: id(40), targetVersion: 1, agrees: true }, { contribution: id(contribution) })]).cards([id(2)])).verdicts.get(id(40))
  assert.equal(await judged(101), undefined)
  assert.deepEqual(await judged(102), { agree: 1, disagree: 0 })
})

test('each record comes with the contributions its versions were part of', async () => {
  const { contributions } = await store.cards([id(1)])
  assert.deepEqual(sorted(contributions.get(id(1))!), [100])
  assert.deepEqual(contributions.get(id(42))!.map((c) => c.context), ['Looking out of the window', 'Going over the wording'])
})

test('phrases are found by every wording they had, with their latest colour', async () => {
  const phrases = await store.phrases()
  assert.deepEqual(['old wording', 'any wording'].map((t) => phrases.get(phraseKey('label', t))?.color.hue), [20, 20])
})

test('questions are found by any of their words, in any order', async () => {
  assert.deepEqual(sorted(await store.searchQuestions('BLUE sky', 10)), [1])
  assert.equal((await store.searchQuestions('', 2)).length, 2)
})

test('the broad questions leave out links that most people reject', async () => {
  assert.deepEqual((await store.entryPoints(10)).map((e) => [Number(e.question.id.slice(-12)), e.beneath.length]), [[6, 1]])
  const rejected = new MemoryStore([...entries, make('evaluation', 90, { target: id(24), targetVersion: 1, agrees: false })])
  assert.deepEqual(await rejected.entryPoints(10), [])
})

test('broken records are reported', () => {
  const broken = (e: Entry) => problemsIn([...entries, e]).length
  const claim = (fields: object, base: object = {}) => broken(make('assertion', 90, { text: '~ x', ...fields }, base))
  assert.equal(broken(make('question', 90, { text: 'Not a question' })), 1)
  assert.equal(claim({ text: 'looks like a fact' }), 1)
  assert.equal(claim({}), 0)
  for (const about of [1, 2, 21, 22, 40, 50]) assert.equal(claim({ about: id(about) }), 0, 'anything in the graph can be judged, a judgement too')
  assert.equal(claim({ about: id(60) }), 1)
  assert.equal(claim({ about: id(90) }), 1, 'a judgement of itself')
  assert.equal(claim({ text: '~ too strong', about: id(21) }), 1, 'the same judgement twice')
  assert.equal(claim({ text: '~ Air scatters  blue light more' }), 1, 'the same claim twice, however it is spaced')
  assert.equal(claim({ topic: 'y' }), 1)
  assert.equal(claim({}, { contribution: id(2) }), 1)
  assert.equal(claim({}, { contribution: undefined }), 1)
  assert.equal(broken(link(90, 2, 99)), 1)
  assert.equal(broken(link(90, 3, 21)), 1, 'only hyperedges lead to a hyperedge')
  assert.equal(broken(link(90, 4, 3)), 1, 'the same link twice')
  assert.equal(broken(link(90, 3, 4)), 0, 'the other way round says something else')
  const phrase = (fields: object) => broken(make('phrase', 90, { use: 'assertion', text: 'x', about: ['source'], color: { hue: 0, strength: 0 }, ...fields }))
  assert.equal(phrase({}), 0)
  assert.equal(phrase({ about: ['evaluation'] }), 1)
  assert.equal(phrase({ use: 'label', about: undefined, from: ['assertion'], to: ['link'] }), 1)
  assert.equal(phrase({ color: { hue: 360, strength: 0 } }), 1)
  assert.equal(phrase({ use: 'label', about: undefined, from: ['assertion'], to: ['assertion'], text: 'any wording' }), 1, 'the same phrase twice')
  assert.equal(broken(make('contribution', 90, { author: 'Ada', context: 'x' })), 1, 'the same account twice')
  assert.equal(broken(make('contribution', 90, { author: 'ada' })), 1)
  assert.equal(broken(make('assertion', 2, { text: '~ x' }, { version: 3 })), 1)
})

test('hyperedges are checked against what their kind can connect', () => {
  const broken = (...e: Entry[]) => problemsIn([...entries, ...e]).length
  assert.equal(broken(edge(90, 'implies', [2, 3], 7)), 0)
  assert.equal(broken(edge(90, 'implies', [3], 50)), 0, 'a source is sound or not')
  assert.equal(broken(edge(90, 'contradicts', [3], 26)), 0, 'a rule holds or not')
  assert.equal(broken(edge(90, 'implies', [3], 1)), 1, 'a question is neither true nor false')
  assert.equal(broken(edge(90, 'implies', [1], 2)), 1)
  assert.equal(broken(edge(90, 'causes', [3], 2)), 1, 'the kinds are never free text')
  assert.equal(broken(edge(90, 'implies', [3], 3)), 1)
  assert.equal(broken(edge(90, 'implies', [3], 7, { weight: 1.5 })), 1)
  assert.equal(broken(edge(90, 'implies', [3], 7, { weight: undefined })), 1)
  assert.equal(broken(edge(90, 'implies', [3], 7, { quote: 'x' })), 1)
  assert.equal(broken(edge(90, 'answers', [3], 1, { weight: 1 })), 1)
  assert.equal(broken(edge(90, 'at-most-one', [2, 7, 9])), 0)
  assert.equal(broken(edge(90, 'at-most-one', [2])), 1)
  assert.equal(broken(edge(90, 'at-least-one', [2, 7], 9)), 1)
  assert.equal(broken(edge(90, 'at-least-one', [2, 7]), edge(91, 'at-least-one', [7, 2])), 1, 'the same one twice, in another order')
  assert.equal(broken(edge(90, 'states', [50, 2], 7)), 2)
  assert.equal(broken(edge(90, 'contradicts', [3], 91), edge(91, 'contradicts', [5], 90)), 1, 'rules about each other in a circle')
})

test('a source is only there once, whichever of its addresses is used', () => {
  const broken = (title: string, ...ids: string[]) => problemsIn([...entries, make('source', 90, { title, ids })]).length
  assert.equal(broken('Another book', 'doi:10.1/X'), 1)
  assert.equal(broken('A book', 'https://example.org'), 0)
  assert.equal(broken('A book'), 0, 'the other one has an address')
  assert.deepEqual(['https://arxiv.org/pdf/2307.12008v2.pdf', 'arXiv:2307.12008', 'https://doi.org/10.48550/arXiv.2307.12008'].map(identifier), Array(3).fill('arxiv:2307.12008'))
  assert.deepEqual(['https://pmc.ncbi.nlm.nih.gov/articles/PMC123/', 'PMC123', 'pmc:PMC123', 'pmc:123'].map(identifier), Array(4).fill('pmc:123'))
  assert.deepEqual(['https://pubmed.ncbi.nlm.nih.gov/42/', 'pmid: 42'].map(identifier), ['pmid:42', 'pmid:42'])
  assert.deepEqual(['http://www.example.org/a/', 'https://example.org/a#b'].map(identifier), Array(2).fill('https://example.org/a'))
})

test('evaluations give a weight to hyperedges, and agree or not with the rest', () => {
  const broken = (target: number, fields: object) => problemsIn([...entries, make('evaluation', 90, { target: id(target), targetVersion: 1, ...fields })]).length
  assert.deepEqual([broken(21, { weight: 0.2 }), broken(22, { agrees: true }), broken(40, { agrees: true })], [0, 0, 0])
  assert.deepEqual([broken(21, { agrees: true }), broken(22, { weight: 1 }), broken(20, { weight: 1 }), broken(2, { agrees: true }), broken(21, {})], [1, 1, 1, 1, 1])
  assert.equal(broken(40, { agrees: true, targetVersion: 3 }), 1)
})

test('a hyperedge about another one floats above it, and comes with all that one needs', async () => {
  const store = new MemoryStore([...entries, edge(90, 'contradicts', [5], 26), edge(91, 'contradicts', [7], 50), edge(92, 'contradicts', [4 + 5], 30)])
  const joint = async (n: number) => (await store.cards([id(5), id(7), id(9)])).joints.find((j) => j.id === id(n))!
  const { onto, layer, cards } = await joint(90)
  assert.deepEqual([onto, layer, cards.map((c) => Number(c.slice(-12)))], [id(26), 2, [5, 2, 9]])
  assert.deepEqual((await joint(91)).to, [3, 5, 11].map(id), 'a source is where the cards are that rest on it')
  assert.deepEqual((await joint(92)).to, [id(3)])
})

// Claim 2 duplicates claim 9 and is withdrawn, so what connects it, and the judgement of one of those, go with it.
const withdrawing = (more: Entry[] = []) => [...entries,
  make('assertion', 2, { text: '~ air scatters blue light more', withdrawn: true, sameAs: id(9) }, { version: 2, contribution: id(102) }), ...more]

test('a withdrawn record leaves the view with what rests on it', async () => {
  const store = new MemoryStore(withdrawing())
  const hood = (await store.neighbourhood(id(1)))!
  assert.deepEqual(sorted(hood.nodes), [1, 5, 6], 'what only the withdrawn claim led to is gone too')
  assert.deepEqual(records(hood.joints), [23, 24])
  assert.equal(hood.judgements.has(id(21)), false)
  assert.deepEqual(sorted((await store.cards([id(2), id(3)])).nodes), [3])
})

test('a version without "withdrawn" brings the record back', async () => {
  const back = make('assertion', 2, { text: '~ air scatters blue light more' }, { version: 3 })
  assert.deepEqual(problemsIn(withdrawing([back])), [])
  assert.deepEqual(sorted((await new MemoryStore(withdrawing([back])).neighbourhood(id(1)))!.nodes), [1, 2, 3, 4, 5, 6, 9, 10, 11, 12])
})

test('what a withdrawn record hides is named, with the reason', () => {
  assert.deepEqual([...hiddenWith(latestOf(withdrawing()))].map(([a, b]) => [Number(a.slice(-12)), Number(b.slice(-12))]), [[20, 2], [21, 2], [26, 2], [40, 21]])
})

test('a withdrawn phrase is no longer offered, under any of its wordings', async () => {
  const gone = make('phrase', 80, { use: 'label', text: 'any wording', from: ['assertion'], to: ['assertion'], color: { hue: 20, strength: 1 }, withdrawn: true }, { version: 3 })
  const phrases = await new MemoryStore([...entries, gone]).phrases()
  assert.equal(phrases.has(phraseKey('label', 'any wording')), false)
  assert.equal(phrases.has(phraseKey('label', 'old wording')), false)
})

test('withdrawing is checked', () => {
  const broken = (e: Entry) => problemsIn(withdrawing([e])).length
  assert.deepEqual(problemsIn(withdrawing()), [])
  assert.equal(broken(make('assertion', 90, { text: '~ x', withdrawn: true })), 1, 'nothing to withdraw in a first version')
  assert.equal(broken(make('assertion', 7, { text: '~ x', withdrawn: false }, { version: 2 })), 1)
  assert.equal(broken(make('assertion', 7, { text: '~ x', sameAs: id(9) }, { version: 2 })), 1, 'the same as, but still there')
  assert.equal(broken(make('assertion', 7, { text: '~ x', withdrawn: true, sameAs: id(1) }, { version: 2 })), 1, 'a claim is never the same as a question')
  assert.equal(broken(make('assertion', 7, { text: '~ x', withdrawn: true, sameAs: id(7) }, { version: 2 })), 1)
  assert.equal(broken(make('assertion', 7, { text: '~ x', withdrawn: true, sameAs: id(2) }, { version: 2 })), 1, 'the same as one that is withdrawn too')
  assert.equal(broken(make('evaluation', 90, { target: id(40), targetVersion: 2, agrees: true })), 1)
  const withdrawnAssertion = make('assertion', 40, { text: '~ too strong', about: id(21), withdrawn: true }, { version: 2 })
  assert.equal(problemsIn([...entries, withdrawnAssertion, make('assertion', 90, { text: '~ too strong', about: id(21) })]).length, 0, 'a withdrawn judgement no longer takes its place')
  assert.equal(problemsIn([...entries, withdrawnAssertion, make('evaluation', 90, { target: id(40), targetVersion: 2, agrees: true })]).length, 1, 'a withdrawn version can\'t be judged')
})
