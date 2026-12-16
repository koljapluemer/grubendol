// Each turn is a year and further out is warmer, after Ed Hawkins' climate spiral. It draws itself month by month.
import { useLayoutEffect, useRef } from 'react'
import type { VisualProps } from '../Visual.tsx'
import { colorOf, monthly, sinceEarly, start } from './temperature.ts'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

const radius = (warming: number) => 17 + warming * 12
const point = (month: number, r: number) => {
  const angle = (month / 12) * 2 * Math.PI
  return `${(50 + r * Math.sin(angle)).toFixed(2)} ${(50 - r * Math.cos(angle)).toFixed(2)}`
}
const steps = sinceEarly.slice(1).map((warming, i) => ({
  path: `M${point(i, radius(sinceEarly[i]))}L${point(i + 1, radius(warming))}`, color: colorOf(monthly[i + 1], 2),
}))

export const duration = 14_000

export default function TemperatureSpiral({ animate }: VisualProps) {
  const lines = useRef<SVGGElement>(null)
  const year = useRef<SVGTextElement>(null)

  useLayoutEffect(() => {
    let drawn = steps.length
    // Set directly, because React would compare all 2,000 lines on each frame.
    return animate((progress) => {
      const until = Math.ceil(progress * steps.length)
      const all = lines.current!.children
      for (let i = Math.min(until, drawn); i < Math.max(until, drawn); i++) all[i].setAttribute('visibility', i < until ? 'visible' : 'hidden')
      year.current!.textContent = String(start + Math.floor(until / 12))
      drawn = until
    })
  }, [animate])

  return <svg viewBox="0 0 100 100" role="img" aria-label="A spiral with one turn for each year since 1850. It widens in every month of the year">
    {[0, 1, 2].map((warming) => <circle key={warming} className="ring" cx={50} cy={50} r={radius(warming)} />)}
    {MONTHS.map((name, i) => {
      const [x, y] = point(i, 46).split(' ')
      return <text key={name} className="aside" x={x} y={y} textAnchor="middle" dominantBaseline="central">{name}</text>
    })}
    <g ref={lines} strokeWidth={0.35} strokeLinecap="round">{steps.map(({ path, color }, i) => <path key={i} d={path} stroke={color} />)}</g>
    {[0, 1, 2].map((warming) => <text key={warming} className="scale" x={50} y={50 + radius(warming)} textAnchor="middle" dominantBaseline="central">{warming ? `+${warming} °C` : '1850–1900'}</text>)}
    <text ref={year} className="large" x={50} y={50} textAnchor="middle" dominantBaseline="central">{start + Math.floor(steps.length / 12)}</text>
  </svg>
}
