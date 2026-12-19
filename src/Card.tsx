// What a card, a link's label and a stub look like. Opening a card or label adds only what the graph doesn't show already.
import { createContext, useContext, type CSSProperties, type ReactNode } from 'react'
import { ChevronDown, ChevronUp, Minus, Plus } from 'lucide-react'
import { BaseEdge, EdgeLabelRenderer, Handle, Position, type Edge, type EdgeProps, type Node, type NodeProps } from '@xyflow/react'
import type { Card as Record, Change, Hyperedge, Kind, Link as LinkRecord } from './model.ts'
import type { Range } from './weigh.ts'
import type { Joint, Surroundings } from './store.ts'
import type { Route } from './route.ts'
import type { Side } from './stub.ts'
import { inWords, Text } from './Text.tsx'
import { useTint } from './tint.ts'

/** How many cards linked to this one aren't shown, and whether some are only shown because it was unfolded. */
export type Stub = { side: Side; more: number; unfolded: boolean }
export type CardNode = Node<{ record: Record; open: boolean; middle: boolean; height?: number; stub?: Stub }, 'card'>
export type LinkEdge = Edge<{ joint: Joint; open: boolean; tint?: string; route?: Route; look: string }, 'link'>

type Graph = { known: Surroundings; hover: (id?: string) => void; toggle: (id: string) => void; unfold: (id: string) => void; fold: (id: string) => void }
export const GraphContext = createContext<Graph>(undefined!)
export const useGraph = () => useContext(GraphContext)

export function Card({ data: { record, middle, open, stub, height } }: NodeProps<CardNode>) {
  const { known } = useGraph(), { id } = record
  const evidence = known.evidence.has(id), range = known.ranges.get(id)
  return <article className={`card ${record.type === 'question' ? 'question' : evidence ? 'evidence' : 'assertion'} ${middle ? 'middle' : ''}`}>
    {/* Other questions move to the middle instead of opening. */}
    {record.type === 'question' && !middle ? <button>{inWords(record.text, known.sources)}</button> : <><Toggle id={id} open={open} /><p className="text"><Text text={record.text} sources={known.sources} /></p></>}
    {range && (open || !evidence) && <Likely range={range} open={open} />}
    {open && !range && record.type === 'assertion' && <p className="quiet">Too much hangs together here to work out how likely this is.</p>}
    {open ? <Details record={record} /> : <Dots of={id} />}
    {stub && <Stubs id={id} stub={stub} height={height} />}
    {/* React Flow needs these to attach links. Where a link really ends is worked out in route.ts. */}
    <Handle type="source" position={Position.Top} isConnectable={false} />
    <Handle type="target" position={Position.Top} isConnectable={false} />
  </article>
}

/** Where an assertion lies between certainly false and certainly true. The bar is as wide as this is uncertain. */
function Likely({ range: { low, high }, open }: { range: Range; open: boolean }) {
  const words = `Likely true: between ${low.toFixed(2)} and ${high.toFixed(2)}, from 0 to 1`
  return <div className="likely" title={words}>
    <span className="scale" role="img" aria-label={words}><i style={{ left: `${low * 100}%`, width: `max(${(high - low) * 100}%, 3px)` }} /></span>
    {open && <span className="quiet">{low.toFixed(2)} to {high.toFixed(2)}, worked out from everything linked to it</span>}
  </div>
}

function Toggle({ id, open }: { id: string; open: boolean }) {
  const { toggle } = useGraph()
  const name = open ? 'Hide details' : 'Show details'
  const Icon = open ? ChevronUp : ChevronDown
  return <button className="toggle" aria-expanded={open} aria-label={name} title={name} onClick={() => toggle(id)}><Icon size={16} aria-hidden /></button>
}

function Stubs({ id, stub: { side, more, unfolded }, height }: { id: string; stub: Stub; height?: number }) {
  const { unfold, fold } = useGraph()
  if (!more && !unfolded) return null
  const name = `Show ${more} more linked ${more === 1 ? 'card' : 'cards'}`
  return <span className={`stub ${side}`} style={{ '--height': `${height}px` } as CSSProperties} onClick={(e) => e.stopPropagation()}>
    {more > 0 && <button aria-label={name} title={name} onClick={() => unfold(id)}><Plus size={12} aria-hidden />{more}</button>}
    {unfolded && <button aria-label="Hide the cards unfolded from here" title="Hide the cards unfolded from here" onClick={() => fold(id)}><Minus size={12} aria-hidden /></button>}
  </span>
}

/** Each dot is an assertion about this record, in that assertion's colour. */
export function Dots({ of }: { of: string }) {
  const tint = useTint(), { known } = useGraph(), all = known.about.get(of)
  if (!all) return null
  const words = all.map((a) => inWords(a.text, known.sources))
  return <span className="dots" role="img" aria-label={`Said about this: ${words.join('. ')}`} title={words.join('\n')}>
    {all.map((a) => <i key={a.id} style={{ background: tint('assertion', a.text) }} />)}
  </span>
}

const MEANS: { [K in Kind]: string } = {
  answers: 'This is a possible answer. Others may be true as well.',
  implies: 'If all it starts from is true, so is what it leads to.', contradicts: 'If all it starts from is true, what it leads to is not.',
  'at-most-one': 'No two of these are true together.', 'at-least-one': 'One or more of these is true.',
}

/** What only shows once a card or label is open. The assertions about it take the place of their dots. */
export function Details({ record }: { record: Record | LinkRecord | Hyperedge }) {
  const { known } = useGraph(), own = known.history.get(record.id) ?? []
  // Text in here can be selected, so dragging doesn't move the graph.
  return <div className="details nopan">
    {record.type === 'hyperedge' && <span>{MEANS[record.kind]}</span>}
    <Rated of={record.id} />
    <About of={record.id} besides={own} />
    <History of={own} />
  </div>
}

/** What each person gives it, from 0 to 1. */
function Rated({ of }: { of: string }) {
  const given = useGraph().known.ratings.get(of)
  return given && <span className="quiet">Rated {given.map((r) => r.toFixed(2)).join(', ')}{given.length > 1 && ` by ${given.length} people`}, from 0 to 1</span>
}

/** The assertions about a record in words, each with those about it underneath. */
function About({ of, besides }: { of: string; besides: Change[] }) {
  const tint = useTint(), { known } = useGraph(), all = known.about.get(of)
  return all && <ul aria-label="Said about this">
    {all.map((a) => <li key={a.id} style={{ borderColor: tint('assertion', a.text) }}><Text text={a.text} sources={known.sources} /> <Rated of={a.id} />
      {/* Those that came with what they are about have the line below in common. */}
      <History of={(known.history.get(a.id) ?? []).filter((c) => !besides.some((b) => b.commit === c.commit))} />
      <About of={a.id} besides={besides} /></li>)}
  </ul>
}

/** Who added or changed something, when, and what they were after. */
function History({ of }: { of: Change[] }) {
  return of.map((c) => <span key={c.commit} className="quiet">{c.by}, {c.date}: {c.message}</span>)
}

/** A link's label is a badge on top of all links, so that it's clear which one it belongs to. */
export function Link({ id, label, markerEnd, data }: EdgeProps<LinkEdge>) {
  const { route, tint, look, joint, open } = data!
  if (!route) return <EdgeLabelRenderer><Badge id={id} label={label} look={`${look} measuring`} record={joint.record} open={open} /></EdgeLabelRenderer>
  const { start, control, end, label: middle } = route
  return <>
    <BaseEdge id={id} path={`M${start.x} ${start.y}Q${control.x} ${control.y} ${end.x} ${end.y}`} markerEnd={markerEnd} interactionWidth={16} style={{ stroke: tint }} />
    <EdgeLabelRenderer>
      <Badge id={id} label={label} look={look} record={joint.record} open={open} style={{ color: tint, transform: `translate(-50%, -50%) translate(${middle.x}px, ${middle.y}px)` }} />
    </EdgeLabelRenderer>
  </>
}

/** Labels are drawn outside their link, so they report hovering themselves. Otherwise moving onto a label would count as leaving the link. */
function Badge({ id, label, record, open, look, style }: { id: string; label: ReactNode; record: Joint['record']; open: boolean; look: string; style?: CSSProperties }) {
  const { hover, toggle } = useGraph()
  return <div className={`badge ${look} ${open ? 'open' : ''}`} data-link={id} style={style} onMouseEnter={() => hover(id)} onMouseLeave={() => hover()}>
    <button aria-expanded={open} title={open ? 'Hide details' : 'Show details'} onClick={() => toggle(id)}>{label}{!open && <Dots of={record.id} />}</button>
    {open && <Details record={record} />}
  </div>
}
