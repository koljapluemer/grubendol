// Fetches the temperature record that the visuals draw. Run with the version to use: node tools/fetch-temperature.ts 5.2.0.0
import { writeFileSync } from 'node:fs'

const version = process.argv[2]
if (!/^5(\.\d+){3}$/.test(version ?? '')) throw new Error('Say which version of HadCRUT to fetch, such as 5.2.0.0')

async function series(step: 'annual' | 'monthly') {
  const response = await fetch(`https://www.metoffice.gov.uk/hadobs/hadcrut5/data/HadCRUT.${version}/analysis/diagnostics/HadCRUT.${version}.analysis.summary_series.global.${step}.csv`)
  if (!response.ok) throw new Error(`${step}: ${response.status}`)
  return (await response.text()).trim().split('\n').slice(1).map((line) => line.split(',')).map(([time, value]) => ({ time, value: Math.round(Number(value) * 1000) / 1000 }))
}

const [annual, monthly] = await Promise.all([series('annual'), series('monthly')])
const start = Number(annual[0].time)
monthly.forEach(({ time }, i) => {
  if (time !== `${start + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`) throw new Error(`A month is missing before ${time}`)
})
// The file gives the year so far as if it were a whole one.
const whole = annual.slice(0, Math.floor(monthly.length / 12))
const now = new Date()
writeFileSync('data/temperature.json', `${JSON.stringify({
  about: `Global mean surface temperature in °C, compared with 1961 to 1990. HadCRUT.${version} data were obtained from http://www.metoffice.gov.uk/hadobs/hadcrut5 on ${now.toISOString().slice(0, 10)} and are © British Crown Copyright, Met Office ${now.getFullYear()}, provided under an Open Government License, http://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/`,
  start, annual: whole.map((y) => y.value), monthly: monthly.map((m) => m.value),
})}\n`)
console.log(`${whole.length} whole years and ${monthly.length} months, until ${monthly.at(-1)!.time}`)
