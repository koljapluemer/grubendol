// The hyperedges that float above the cards: a plate for each, legs down to its members, and a shadow on the ground.
// GraphView.tsx sets how far each layer shifts as the view moves (--px, --py, --lift), and how far its shadow falls
// from it (--sx, --sy). Nothing here is drawn again for that.
import type { CSSProperties } from 'react'
import { ViewportPortal } from '@xyflow/react'
import type { Hyperedge, Kind } from './model.ts'
import type { Point, Size } from './geometry.ts'
import type { Joint } from './store.ts'
import { Details, Dots, useGraph } from './Card.tsx'
import { css } from './tint.ts'

/** From the edge of a member to the plate. Where a member is a plate itself, `foot` is the layer of that. */
export type Leg = { card: Point; control: Point; plate: Point; arrow: boolean; foot: number }
export type Plate = { joint: Joint; at?: Point; size: Size; legs: Leg[]; look: string; open: boolean }

type Floating = Exclude<Kind, 'states' | 'answers'>
export const WORDS: Record<Floating, string> = { implies: 'implies', contradicts: 'contradicts', 'at-most-one': 'at most one', 'at-least-one': 'at least one' }
const TINTS: Record<Floating, string> = {
  implies: css({ hue: 195, strength: 0.8 }), contradicts: css({ hue: 30, strength: 0.8 }),
  'at-most-one': css({ hue: 330, strength: 0.6 }), 'at-least-one': css({ hue: 285, strength: 0.6 }),
}
const kindOf = (j: Joint) => (j.record as Hyperedge).kind as Floating

/** Moves the plate's end of a leg, or of its shadow, while the other end stays: a shear, so that CSS can do it without drawing the leg again. */
function lean({ card, plate, foot }: Leg, layer: number, by: 'p' | 's'): CSSProperties {
  const [x, y] = [plate.x - card.x, plate.y - card.y], square = x * x + y * y || 1
  const [a, b] = [x / square, y / square], c = -(card.x * a + card.y * b)
  /** `times` of how far the plate's end moves beyond the other, and `foot` of how far that one does. */
  const part = (axis: 'x' | 'y', times: number, plus = 0, foots = 0) => {
    const shift = times * (layer - foot) + foots, lift = times * (layer * plate[axis] - foot * card[axis]) + foots * card[axis]
    return `calc(${plus} + var(--${by}${axis}) * ${shift.toFixed(8)}${by === 'p' ? ` + var(--lift) * ${lift.toFixed(8)}` : ''})`
  }
  return { transform: `matrix(${part('x', a, 1)}, ${part('y', a)}, ${part('x', b)}, ${part('y', b, 1)}, ${part('x', c, 0, foot)}, ${part('y', c, 0, foot)})` }
}
const path = ({ card, control, plate, arrow }: Leg) => {
  const [from, to] = arrow ? [plate, card] : [card, plate]
  return `M${from.x} ${from.y}Q${control.x} ${control.y} ${to.x} ${to.y}`
}

export function Hyperedges({ plates }: { plates: Plate[] }) {
  const { known, hover } = useGraph()
  /** The likelier the rule is to hold, the thicker its legs. */
  const width = (id: string) => { const all = known.weights.get(id) ?? [0]; return 1 + 2.5 * (all.reduce((a, b) => a + b) / all.length) }
  const placed = plates.filter((p) => p.at)
  return <ViewportPortal>
    <svg className="shadows" aria-hidden>
      {placed.map(({ joint: { id, layer }, at, size, legs, look }) => <g key={id} className={look}>
        {legs.map((l, i) => <path key={i} d={path(l)} strokeWidth={width(id) + 2} style={lean(l, layer, 's')} />)}
        <rect x={at!.x - size.width / 2} y={at!.y - size.height / 2} width={size.width} height={size.height} rx={size.height / 2}
          style={{ transform: `translate(calc(var(--sx) * ${layer}px), calc(var(--sy) * ${layer}px))` }} />
      </g>)}
    </svg>
    <svg className="legs" aria-hidden>
      <defs>{Object.entries(TINTS).map(([kind, color]) => <marker key={kind} id={`arrow-${kind}`} viewBox="0 0 10 10" refX={9} refY={5} markerUnits="userSpaceOnUse" markerWidth={12} markerHeight={12} orient="auto"><path d="M0 0L10 5L0 10z" style={{ fill: color }} /></marker>)}</defs>
      {placed.map(({ joint, legs, look }) => <g key={joint.id} className={look} style={{ stroke: TINTS[kindOf(joint)] }} onMouseEnter={() => hover(joint.id)} onMouseLeave={() => hover()}>
        {legs.map((l, i) => <g key={i} style={lean(l, joint.layer, 'p')}>
          <path className="reach" d={path(l)} />
          <path d={path(l)} strokeWidth={width(joint.id)} markerEnd={l.arrow ? `url(#arrow-${kindOf(joint)})` : undefined} />
          {!l.arrow && <circle cx={l.card.x} cy={l.card.y} r={4} style={{ fill: TINTS[kindOf(joint)] }} />}
        </g>)}
      </g>)}
    </svg>
    {plates.map((p) => <PlateOf key={p.joint.id} {...p} />)}
  </ViewportPortal>
}

function PlateOf({ joint: { id, record, layer }, at, look, open }: Plate) {
  const { hover, toggle } = useGraph(), kind = (record as Hyperedge).kind as Floating
  const shift = (axis: string, by: number) => `calc(${by}px + (var(--${axis}) + var(--lift) * ${by}) * ${layer}px)`
  return <div className={`badge plate nopan ${look} ${open ? 'open' : ''} ${at ? '' : 'measuring'}`} data-link={id} onMouseEnter={() => hover(id)} onMouseLeave={() => hover()}
    style={{ color: TINTS[kind], zIndex: open ? undefined : 10 + layer, transform: at && `translate(-50%, -50%) translate(${shift('px', at.x)}, ${shift('py', at.y)})` }}>
    <button aria-expanded={open} title={open ? 'Hide details' : 'Show details'} onClick={() => toggle(id)}>{WORDS[kind]}{!open && <Dots of={[record.id]} />}</button>
    {open && <Details record={record} />}
  </div>
}
