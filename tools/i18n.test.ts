import { test } from 'node:test'
import assert from 'node:assert/strict'
import { i18nIn, LOCALES, wordsIn } from '../src/i18n.ts'
import { isProse } from './lint.ts'

/** Each text by its full key. */
const textsIn = (words: object, at = ''): [string, string][] =>
  Object.entries(words).flatMap(([key, value]) => (typeof value === 'string' ? [[at + key, value]] : textsIn(value, `${at}${key}.`)))
const filledIn = (text: string) => [...text.matchAll(/{{(\w+)/g)].map((m) => m[1]).sort()

test('all languages have the same texts, with the same things filled in', () => {
  const shape = (words: object) => Object.fromEntries(textsIn(words).map(([key, text]) => [key, filledIn(text)]))
  for (const words of Object.values(LOCALES)) {
    assert.deepEqual(shape(words), shape(LOCALES.en))
    for (const [key, text] of textsIn(words)) assert.ok(text.trim(), key)
  }
})

test('plurals and numbers follow the language', () => {
  assert.equal(wordsIn('en')('card.unfold', { count: 1 }), 'Show 1 more linked card')
  assert.equal(wordsIn('en')('card.likely', { low: 0.2, high: 0.456 }), 'Likely true: 0.20 to 0.46')
  assert.equal(wordsIn('de')('card.likely', { low: 0.2, high: 0.456 }), 'Wahrscheinlich wahr: 0,20 bis 0,46')
})

test('a language without words of its own gets the English ones', () => {
  assert.equal(wordsIn('fr')('language'), 'Language')
  const fr = i18nIn('fr')
  assert.equal(fr.t('language'), 'Language')
  assert.equal(fr.language, 'fr')
  assert.equal(i18nIn('de').t('language'), 'Sprache')
})

test('the lint rule tells words from code', () => {
  for (const words of ['Start', 'Show 0 more', 'no matches', '<h2>Named in</h2>', '<img alt="A picture">', 'from 0, worked out']) assert.ok(isProse(words), words)
  for (const code of ['at-most-one', 'popstate', 'M0 0L10 5L0 10z', '<a href="0">0</a>', '.card [lang]', 'calc(0px + var(--sx) * 0px)', '<style>body{font:15px system-ui}</style>']) assert.ok(!isProse(code), code)
})
