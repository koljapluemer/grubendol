// The temperature record as the visuals need it, with one colour scale so that the same colour means the same in each of them.
import record from '../../data/temperature.json' with { type: 'json' }

export const { start, annual, monthly } = record
export const lastYear = start + annual.length - 1

const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length
const annualMean = (from: number, to: number) => mean(annual.slice(from - start, to - start + 1))

/** Each month compared with the same month in 1850 to 1900, before most emissions. */
const early = Array.from({ length: 12 }, (_, month) => mean(monthly.filter((_, i) => i % 12 === month && i < 51 * 12)))
export const sinceEarly = monthly.map((value, i) => value - early[i % 12])

/** Ed Hawkins' choice for the stripes: blue is below the average of 1961 to 2010 and red is above. The colours are from ColorBrewer. */
const usual = annualMean(1961, 2010)
export const COLORS = ['#08306b', '#08519c', '#2171b5', '#4292c6', '#6baed6', '#9ecae1', '#c6dbef', '#deebf7',
  '#fee0d2', '#fcbba1', '#fc9272', '#fb6a4a', '#ef3b2c', '#cb181d', '#a50f15', '#67000d']
/** As far as the most unusual year, in both directions, so that neither side looks stronger than it is. */
export const reach = Math.max(...annual.map((value) => Math.abs(value - usual)))
/** Leaving out the darkest colours at both ends keeps thin lines visible on the dark square. */
export const colorOf = (value: number, leaveOut = 0) => {
  const at = Math.floor(((value - usual) / reach + 1) / 2 * COLORS.length)
  return COLORS[Math.max(leaveOut, Math.min(COLORS.length - 1 - leaveOut, at))]
}
export const fromUsual = (value: number) => value - usual
/** With a real minus sign, and always with a sign. */
export const signed = (value: number, digits = 2) => `${value < 0 ? '−' : '+'}${Math.abs(value).toFixed(digits)} °C`
