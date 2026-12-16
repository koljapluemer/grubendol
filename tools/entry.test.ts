import { test } from 'node:test'
import assert from 'node:assert/strict'
import { broadQuestions } from '../src/entry.ts'
import type { Question, Relationship } from '../src/model.ts'

const id = (n: number) => `00000000-0000-7000-8000-${String(n).padStart(12, '0')}`
const base = (n: number) => ({ id: id(n), version: 1, author: 'person/ada', created: '2026-01-01' })
const question = (n: number): Question => ({ type: 'question', text: `Question ${n}?`, ...base(n) })
let next = 1000
const link = (from: number, to: number, label = 'any wording'): Relationship =>
  ({ type: 'relationship', from: id(from), to: id(to), label, ...base(next++) })

const questions = (...ns: number[]) => ns.map(question)
const found = (qs: Question[], links: Relationship[]) =>
  broadQuestions(qs, links).map((e) => [Number(e.question.id.slice(-12)), e.beneath.length, e.under.map((q) => Number(q.id.slice(-12))).sort()])

test('a question that others lead into, and that leads into nothing, is broad', () => {
  assert.deepEqual(found(questions(1, 2, 3), [link(2, 1), link(3, 1)]), [[1, 2, [2, 3]]])
})

test('questions linked to no other question are not broad, however much they hold', () => {
  assert.deepEqual(found(questions(1, 2), []), [])
})

test('only the broadest of a chain is given, with everything beneath it counted', () => {
  assert.deepEqual(found(questions(1, 2, 3, 4), [link(4, 3), link(3, 2), link(2, 1)]), [[1, 3, [2]]])
})

test('a question beneath two broad ones counts for both', () => {
  assert.deepEqual(found(questions(1, 2, 3, 4), [link(3, 1), link(3, 2), link(4, 2)]), [[2, 2, [3, 4]], [1, 1, [3]]])
})

test('questions that lead into each other in a circle are given once', () => {
  assert.deepEqual(found(questions(1, 2, 3), [link(1, 2), link(2, 1), link(3, 2)]), [[1, 2, [2]]])
})

test('a circle that leads on into a broader question is not broad', () => {
  assert.deepEqual(found(questions(1, 2, 3), [link(1, 2), link(2, 1), link(2, 3)]), [[3, 2, [2]]])
})

// 10 is a belief, so it is not among the questions.
test('links through beliefs, links to a question itself, and links to missing questions are left out', () => {
  const links = [link(10, 1), link(2, 10), link(1, 1), link(2, 99)]
  assert.deepEqual(found(questions(1, 2), links), [])
})

test('the wording of a link makes no difference, only its direction', () => {
  const qs = questions(1, 2, 3)
  assert.deepEqual(found(qs, [link(2, 1, 'is part of'), link(3, 1, 'xyz')]), found(qs, [link(2, 1, 'bears on'), link(3, 1, '')]))
})

test('ties go to the older question, whatever order the records come in', () => {
  const links = [link(3, 1), link(4, 2)]
  assert.deepEqual(found(questions(1, 2, 3, 4), links), found(questions(4, 3, 2, 1), links))
  assert.deepEqual(found(questions(1, 2, 3, 4), links).map(([q]) => q), [1, 2])
})
