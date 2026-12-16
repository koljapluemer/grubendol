// One stripe for each year, after Ed Hawkins' warming stripes (https://showyourstripes.info). Point at one to read it.
import { useState } from 'react'
import { annual, colorOf, COLORS, fromUsual, lastYear, reach, signed, start } from './temperature.ts'

const WIDTH = 100 / annual.length
const HEIGHT = 82
/** Where the colour scale is. */
const SCALE = { x: 57, width: 25 }
const STEP = SCALE.width / COLORS.length

export default function WarmingStripes() {
  const [year, setYear] = useState<number>()
  return <svg viewBox="0 0 100 100" role="img" aria-label={`One stripe for each year from ${start} to ${lastYear}, coloured by temperature`}>
    <g onMouseLeave={() => setYear(undefined)}>
      {/* A little too wide, so that no gaps show between them. */}
      {annual.map((value, i) => <rect key={i} x={i * WIDTH} width={WIDTH + 0.1} height={HEIGHT} fill={colorOf(value)} onMouseEnter={() => setYear(start + i)} />)}
      {year !== undefined && <rect className="pointed" x={(year - start) * WIDTH} width={WIDTH} height={HEIGHT} />}
    </g>
    <text x={3} y={88}>{start}</text>
    <text x={97} y={88} textAnchor="end">{lastYear}</text>
    {year !== undefined && <text x={50} y={88} textAnchor="middle">{year}: {signed(fromUsual(annual[year - start]))}</text>}
    <g className="aside">
      <text x={3} y={96}>Versus 1961–2010</text>
      <text x={SCALE.x - 1.5} y={96} textAnchor="end">{signed(-reach, 1).replace(' °C', '')}</text>
      {COLORS.map((color, i) => <rect key={color} x={SCALE.x + i * STEP} y={93} width={STEP + 0.1} height={3.4} fill={color} />)}
      <text x={97} y={96} textAnchor="end">{signed(reach, 1)}</text>
    </g>
  </svg>
}
