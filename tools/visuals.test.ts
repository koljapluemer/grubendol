// Facts that we read off the temperature record ourselves must still hold when newer data is fetched.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { annual, monthly, sinceEarly, start } from '../src/visuals/temperature.ts'

test('every month of the year has become warmer: by 1.1 °C or more from 1850 to 1900 until 2016 to 2025', () => {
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
