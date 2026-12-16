// One stripe for each year, after Ed Hawkins' warming stripes (https://showyourstripes.info). Point at one to read it.
import { useState } from 'react'
import { annual, colorOf, fromUsual, lastYear, signed, start } from './temperature.ts'

const WIDTH = 100 / annual.length

export default function WarmingStripes() {
  const [year, setYear] = useState<number>()
  return <svg viewBox="0 0 100 100" role="img" aria-label={`One stripe for each year from ${start} to ${lastYear}, from mostly blue to ever darker red`}>
    <g onMouseLeave={() => setYear(undefined)}>
      {/* A little too wide, so that no gaps show between them. */}
      {annual.map((value, i) => <rect key={i} x={i * WIDTH} width={WIDTH + 0.1} height={88} fill={colorOf(value)} onMouseEnter={() => setYear(start + i)} />)}
      {year !== undefined && <rect className="pointed" x={(year - start) * WIDTH} width={WIDTH} height={88} />}
    </g>
    <text x={3} y={95.5}>{start}</text>
    <text x={97} y={95.5} textAnchor="end">{lastYear}</text>
    <text className={year === undefined ? 'aside' : ''} x={50} y={95.5} textAnchor="middle">
      {year === undefined ? 'Compared with 1961–2010' : `${year}: ${signed(fromUsual(annual[year - start]))}`}
    </text>
  </svg>
}
