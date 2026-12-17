import { test } from 'node:test'
import assert from 'node:assert/strict'
import { hiddenWith, phraseKey, problemsIn, type Entry } from '../src/model.ts'
import { MemoryStore } from '../src/store.ts'

const id = (n: number) => `00000000-0000-7000-8000-${String(n).padStart(12, '0')}`
const make = (type: Entry['type'], n: number, fields: object, base: object = {}) =>
  ({ type, id: id(n), version: 1, ...(type !== 'contribution' && { contribution: id(100) }), created: '2026-01-01', ...fields, ...base }) as Entry
const source = { title: 'A book' }
const link = (n: number, from: number, to: number) => make('relationship', n, { from: id(from), to: id(to), label: 'any wording' })

const entries: Entry[] = [
  make('contribution', 100, { author: 'ada', context: 'Looking out of the window' }),
  make('contribution', 101, { author: 'ada', context: 'Going over the wording' }),
  make('contribution', 102, { author: 'ben', context: 'Doubting everything' }),
  make('question', 1, { text: 'Why is the sky blue?' }),
  make('belief', 2, { text: '~ air scatters blue light more' }),
  make('evidence', 3, { text: 'Sunsets are red', source }),
  make('question', 4, { text: 'Why are sunsets red?' }),
  make('evidence', 5, { text: 'The sky is blue on every continent', source }),
  make('question', 6, { text: 'Why do things have colours?' }),
  make('belief', 7, { text: '~ answers only the wider question' }),
  make('question', 8, { text: 'Is anyone out there?' }),
  make('belief', 9, { text: '~ is needed by the scattering belief' }),
  make('belief', 10, { text: '~ is needed by the belief that is needed' }),
  make('evidence', 11, { text: 'Speaks only to the belief furthest out', source }),
  make('question', 12, { text: 'Is that evidence any good?' }),
  link(20, 2, 1), link(21, 3, 2), link(22, 4, 3), link(23, 5, 1), link(24, 1, 6), link(25, 7, 6), link(26, 2, 9),
  link(27, 9, 10), link(28, 11, 10), link(29, 12, 11),
  make('assertion', 40, { text: 'Too strong', target: id(21) }),
  make('assertion', 42, { text: 'First wording', target: id(1) }),
  make('assertion', 42, { text: 'Second wording', target: id(1) }, { version: 2, contribution: id(101) }),
  make('evaluation', 60, { target: id(42), targetVersion: 1, agrees: true }),
  make('evaluation', 61, { target: id(42), targetVersion: 2, agrees: true }),
  make('evaluation', 62, { target: id(42), targetVersion: 2, agrees: false }, { created: '2026-01-02' }),
  make('evaluation', 63, { target: id(42), targetVersion: 2, agrees: true }, { contribution: id(102) }),
  make('evaluation', 64, { target: id(21), targetVersion: 1, agrees: false }),
  make('phrase', 80, { use: 'label', text: 'old wording', from: ['evidence'], to: ['belief'], color: { hue: 10, strength: 1 } }),
  make('phrase', 80, { use: 'label', text: 'any wording', from: ['evidence'], to: ['belief'], color: { hue: 20, strength: 1 } }, { version: 2 }),
]
const store = new MemoryStore(entries)
const sorted = (xs: Iterable<{ id: string }>) => [...xs].map((x) => Number(x.id.slice(-12))).sort((a, b) => a - b)

test('the fixture itself is valid', () => assert.deepEqual(problemsIn(entries), []))

test('a neighbourhood holds what belongs to its question and nothing else', async () => {
  const hood = (await store.neighbourhood(id(1)))!
  assert.deepEqual(sorted(hood.nodes), [1, 2, 3, 4, 5, 6, 9, 10, 11, 12])
  assert.deepEqual(sorted(hood.relationships), [20, 21, 22, 23, 24, 26, 27, 28, 29])
  assert.deepEqual([...hood.assertions].map(([about, all]) => [about, all.length]), [[id(1), 1], [id(21), 1]])
})

test('only questions have a neighbourhood', async () => {
  assert.equal(await store.neighbourhood(id(2)), undefined)
  assert.equal(await store.neighbourhood(id(99)), undefined)
})

test('links that leave a neighbourhood are kept apart from those within it', async () => {
  assert.deepEqual(sorted((await store.neighbourhood(id(1)))!.beyond), [25])
})

test('cards come with all of their links, wherever those lead, and with how those are judged', async () => {
  const { nodes, relationships, assertions, verdicts } = await store.cards([id(3), id(7), id(40), id(99)])
  assert.deepEqual([sorted(nodes), sorted(relationships)], [[3, 7], [21, 22, 25]])
  assert.deepEqual(assertions.get(id(21))!.map((a) => a.text), ['Too strong'])
  assert.deepEqual([...verdicts], [[id(21), { agree: 0, disagree: 1 }]])
})

test('the latest version wins, and evaluations of earlier ones do not count', async () => {
  const { assertions, verdicts } = await store.cards([id(1)])
  assert.deepEqual(assertions.get(id(1))!.map((a) => a.text), ['Second wording'])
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
  assert.equal(broken(make('question', 90, { text: 'Not a question' })), 1)
  assert.equal(broken(make('belief', 90, { text: 'looks like a fact' })), 1)
  assert.equal(broken(link(90, 2, 99)), 1)
  assert.equal(broken(link(90, 2, 60)), 1)
  assert.equal(broken(link(90, 3, 21)), 1, 'a reason for a link would be hidden')
  assert.equal(broken(link(90, 3, 40)), 1, 'a reason for an assertion would be hidden')
  assert.equal(broken(link(90, 40, 2)), 1)
  assert.equal(broken(make('assertion', 90, { text: 'x', target: id(40) })), 1, 'an assertion about an assertion would be hidden')
  assert.equal(broken(make('assertion', 90, { text: 'Too strong', target: id(21) })), 1, 'the same judgement twice')
  assert.equal(broken(link(90, 3, 2)), 1, 'the same link twice')
  assert.equal(broken(link(90, 2, 3)), 0, 'the other way round says something else')
  assert.equal(broken(make('belief', 90, { text: '~ Air scatters  blue light more' })), 1, 'the same belief twice, however it is spaced')
  assert.equal(broken(make('evidence', 90, { text: 'Sunsets are red', source })), 1, 'the same evidence from the same source twice')
  assert.equal(broken(make('evidence', 90, { text: 'Sunsets are red', source: { title: 'Another book' } })), 0, 'another source finding the same')
  const phrase = (fields: object) => broken(make('phrase', 90, { use: 'assertion', text: 'x', about: ['belief'], color: { hue: 0, strength: 0 }, ...fields }))
  assert.equal(phrase({}), 0)
  assert.equal(phrase({ about: ['evaluation'] }), 1)
  assert.equal(phrase({ use: 'label', about: undefined, from: ['belief'], to: ['relationship'] }), 1)
  assert.equal(phrase({ color: { hue: 360, strength: 0 } }), 1)
  assert.equal(phrase({ use: 'label', about: undefined, from: ['belief'], to: ['belief'], text: 'any wording' }), 1, 'the same phrase twice')
  assert.equal(broken(make('assertion', 90, { text: 'x', target: id(60) })), 1)
  assert.equal(broken(make('evaluation', 90, { target: id(42), targetVersion: 3, agrees: true })), 1)
  assert.equal(broken(make('evaluation', 90, { target: id(2), targetVersion: 1, agrees: true })), 1, 'beliefs are judged with assertions')
  assert.equal(broken(make('belief', 90, { text: '~ x' }, { contribution: id(2) })), 1)
  assert.equal(broken(make('belief', 90, { text: '~ x' }, { contribution: undefined })), 1)
  assert.equal(broken(make('contribution', 90, { author: 'Ada', context: 'x' })), 1, 'the same account twice')
  assert.equal(broken(make('contribution', 90, { author: 'ada' })), 1)
  assert.equal(broken(make('belief', 90, { text: '~ x', topic: 'y' })), 1)
  assert.equal(broken(make('belief', 2, { text: '~ x' }, { version: 3 })), 1)
})

// Belief 2 duplicates belief 9 and is withdrawn, so its links, and the assertion about one of them, go with it.
const withdrawing = (more: Entry[] = []) => [...entries,
  make('belief', 2, { text: '~ air scatters blue light more', withdrawn: true, sameAs: id(9) }, { version: 2, contribution: id(102) }), ...more]

test('a withdrawn record leaves the view with its links and the assertions about them', async () => {
  const store = new MemoryStore(withdrawing())
  const hood = (await store.neighbourhood(id(1)))!
  assert.deepEqual(sorted(hood.nodes), [1, 5, 6], 'what only the withdrawn belief led to is gone too')
  assert.deepEqual(sorted(hood.relationships), [23, 24])
  assert.equal(hood.assertions.has(id(21)), false)
  assert.deepEqual(sorted((await store.cards([id(2), id(3)])).nodes), [3])
})

test('a version without "withdrawn" brings the record back', async () => {
  const back = make('belief', 2, { text: '~ air scatters blue light more' }, { version: 3 })
  assert.deepEqual(problemsIn(withdrawing([back])), [])
  assert.deepEqual(sorted((await new MemoryStore(withdrawing([back])).neighbourhood(id(1)))!.nodes), [1, 2, 3, 4, 5, 6, 9, 10, 11, 12])
})

test('what a withdrawn record hides is named, with the reason', () => {
  const latest = withdrawing().filter((e) => !(e.id === id(2) && e.version === 1) && !(e.id === id(42) && e.version === 1) && !(e.id === id(80) && e.version === 1))
  assert.deepEqual([...hiddenWith(latest)].map(([a, b]) => [Number(a.slice(-12)), Number(b.slice(-12))]), [[20, 2], [21, 2], [26, 2], [40, 21]])
})

test('a withdrawn phrase is no longer offered, under any of its wordings', async () => {
  const gone = make('phrase', 80, { use: 'label', text: 'any wording', from: ['evidence'], to: ['belief'], color: { hue: 20, strength: 1 }, withdrawn: true }, { version: 3 })
  const phrases = await new MemoryStore([...entries, gone]).phrases()
  assert.equal(phrases.has(phraseKey('label', 'any wording')), false)
  assert.equal(phrases.has(phraseKey('label', 'old wording')), false)
})

test('withdrawing is checked', () => {
  const broken = (e: Entry) => problemsIn(withdrawing([e])).length
  assert.deepEqual(problemsIn(withdrawing()), [])
  assert.equal(broken(make('belief', 90, { text: '~ x', withdrawn: true })), 1, 'nothing to withdraw in a first version')
  assert.equal(broken(make('belief', 7, { text: '~ x', withdrawn: false }, { version: 2 })), 1)
  assert.equal(broken(make('belief', 7, { text: '~ x', sameAs: id(9) }, { version: 2 })), 1, 'the same as, but still there')
  assert.equal(broken(make('belief', 7, { text: '~ x', withdrawn: true, sameAs: id(1) }, { version: 2 })), 1, 'a belief is never the same as a question')
  assert.equal(broken(make('belief', 7, { text: '~ x', withdrawn: true, sameAs: id(7) }, { version: 2 })), 1)
  assert.equal(broken(make('belief', 7, { text: '~ x', withdrawn: true, sameAs: id(2) }, { version: 2 })), 1, 'the same as one that is withdrawn too')
  assert.equal(broken(make('evaluation', 90, { target: id(40), targetVersion: 2, agrees: true })), 1)
  const withdrawnAssertion = make('assertion', 40, { text: 'Too strong', target: id(21), withdrawn: true }, { version: 2 })
  assert.equal(problemsIn([...entries, withdrawnAssertion, make('assertion', 90, { text: 'Too strong', target: id(21) })]).length, 0, 'a withdrawn judgement no longer takes its place')
  assert.equal(problemsIn([...entries, withdrawnAssertion, make('evaluation', 90, { target: id(40), targetVersion: 2, agrees: true })]).length, 1, 'a withdrawn version can\'t be judged')
})
