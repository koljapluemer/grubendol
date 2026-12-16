// What a card, a link's label and a stub look like. Opening a card or label adds only what the graph doesn't show already.
import { createContext, useContext, type CSSProperties, type ReactNode } from 'react'
import { BaseEdge, EdgeLabelRenderer, Handle, Position, type Edge, type EdgeProps, type Node, type NodeProps } from '@xyflow/react'
import type { Assertion, Card as Record, Relationship } from './model.ts'
import type { Verdicts } from './store.ts'
import type { Route } from './route.ts'
import type { Side } from './unfold.ts'
import { useTint } from './tint.ts'

type Judged = { assertions: Assertion[]; open: boolean }
/** How many cards linked to this one aren't shown, and whether some are only shown because it was unfolded. */
export type Stub = { side: Side; more: number; unfolded: boolean }
export type CardNode = Node<Judged & { record: Record; middle: boolean; height?: number; stub?: Stub }, 'card'>
export type LinkEdge = Edge<Judged & { record: Relationship; tint?: string; route?: Route; look: string }, 'link'>

type Graph = { hover: (id?: string) => void; unfold: (id: string) => void; fold: (id: string) => void; verdicts: Map<string, Verdicts> }
export const GraphContext = createContext<Graph>({ hover() {}, unfold() {}, fold() {}, verdicts: new Map() })

export function Card({ data: { record, middle, assertions, open, stub, height } }: NodeProps<CardNode>) {
  const source = record.type === 'evidence' ? record.source : undefined
  // Other questions move to the middle instead of opening.
  const opens = middle || record.type !== 'question'
  return <article className={`card ${record.type} ${middle ? 'middle' : ''}`}>
    <button aria-expanded={opens ? open : undefined}>{record.text}</button>
    {source && <p className="quiet">{open && source.url
      ? <a href={source.url} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>{source.title}</a> : source.title}</p>}
    {open ? <Details record={record} assertions={assertions} /> : <Dots assertions={assertions} />}
    {stub && <Stubs id={record.id} stub={stub} height={height} />}
    {/* React Flow needs these to attach links. Where a link really ends is worked out in route.ts. */}
    <Handle type="source" position={Position.Top} isConnectable={false} />
    <Handle type="target" position={Position.Top} isConnectable={false} />
  </article>
}

function Stubs({ id, stub: { side, more, unfolded }, height }: { id: string; stub: Stub; height?: number }) {
  const { unfold, fold } = useContext(GraphContext)
  if (!more && !unfolded) return null
  const name = `Show ${more} more linked ${more === 1 ? 'card' : 'cards'}`
  return <span className={`stub ${side}`} style={{ '--height': `${height}px` } as CSSProperties} onClick={(e) => e.stopPropagation()}>
    {more > 0 && <button aria-label={name} title={name} onClick={() => unfold(id)}>+{more}</button>}
    {unfolded && <button aria-label="Hide the cards unfolded from here" title="Hide the cards unfolded from here" onClick={() => fold(id)}>−</button>}
  </span>
}

/** Each dot is an assertion about a card or link, in that assertion's colour. */
function Dots({ assertions }: { assertions: Assertion[] }) {
  const tint = useTint()
  if (!assertions.length) return null
  return <span className="dots" role="img" aria-label={`Assertions: ${assertions.map((a) => a.text).join('. ')}`} title={assertions.map((a) => a.text).join('\n')}>
    {assertions.map((a) => <i key={a.id} style={{ background: tint('assertion', a.text) }} />)}
  </span>
}

/** What only shows once a card or label is open. The assertions take the place of their dots. */
function Details({ record, assertions }: { record: Record | Relationship; assertions: Assertion[] }) {
  const tint = useTint()
  const { verdicts } = useContext(GraphContext)
  const count = (id: string) => {
    const v = verdicts.get(id)
    return v && <span className="quiet">{v.agree} agree, {v.disagree} disagree</span>
  }
  // Text in here can be selected, so clicking it doesn't close the card and dragging doesn't move the graph.
  return <div className="details nopan" onClick={(e) => e.stopPropagation()}>
    {record.type === 'evidence' && record.quote && <blockquote>{record.quote}</blockquote>}
    {count(record.id)}
    {assertions.length > 0 && <ul aria-label="Assertions">
      {assertions.map((a) => <li key={a.id} style={{ borderColor: tint('assertion', a.text) }}>{a.text} {count(a.id)}</li>)}
    </ul>}
    <p className="quiet">By {record.author.replace(/^\w+\//, '')}, {record.created.slice(0, 10)}{record.version > 1 && `, version ${record.version}`}</p>
  </div>
}

/** A link's label is a badge on top of all links, so that it's clear which one it belongs to. */
export function Link({ id, label, markerEnd, data }: EdgeProps<LinkEdge>) {
  const { route, tint, look, ...judged } = data!
  if (!route) return <EdgeLabelRenderer><Badge id={id} label={label} look={`${look} measuring`} {...judged} /></EdgeLabelRenderer>
  const { start, control, end, label: middle } = route
  return <>
    <BaseEdge id={id} path={`M${start.x} ${start.y}Q${control.x} ${control.y} ${end.x} ${end.y}`} markerEnd={markerEnd} interactionWidth={16} style={{ stroke: tint }} />
    <EdgeLabelRenderer>
      <Badge id={id} label={label} look={look} {...judged} style={{ color: tint, transform: `translate(-50%, -50%) translate(${middle.x}px, ${middle.y}px)` }} />
    </EdgeLabelRenderer>
  </>
}

/** Labels are drawn outside their link, so they report hovering themselves. Otherwise moving onto a label would count as leaving the link. */
function Badge({ id, label, record, assertions, open, look, style }: Judged & { id: string; label: ReactNode; record: Relationship; look: string; style?: CSSProperties }) {
  const { hover } = useContext(GraphContext)
  return <div className={`badge ${look} ${open ? 'open' : ''}`} data-link={id} style={style} onMouseEnter={() => hover(id)} onMouseLeave={() => hover()}>
    <button aria-expanded={open}>{label}{!open && <Dots assertions={assertions} />}</button>
    {open && <Details record={record} assertions={assertions} />}
  </div>
}
