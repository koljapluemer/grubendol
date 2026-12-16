// What the cards say about the temperature record must still hold when newer data is fetched.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { annual, lastYear, monthly, sinceEarly, start } from '../src/visuals/temperature.ts'

test('every year from 2015 to 2025 was warmer than any year before', () => {
  const at = 2015 - start
  assert.equal(start, 1850)
  assert.ok(lastYear >= 2025)
  assert.ok(Math.min(...annual.slice(at, 2026 - start)) > Math.max(...annual.slice(0, at)))
})

test('every month of the year was at least 1.1 °C warmer from 2016 to 2025 than from 1850 to 1900', () => {
  const recent = sinceEarly.slice((2016 - start) * 12, (2026 - start) * 12)
  for (let month = 0; month < 12; month++) {
    const values = recent.filter((_, i) => i % 12 === month)
    assert.equal(values.length, 10)
    assert.ok(values.reduce((a, b) => a + b) / 10 >= 1.1)
  }
})

test('the year so far is not among the whole years', () => {
  assert.equal(annual.length, Math.floor(monthly.length / 12))
})
