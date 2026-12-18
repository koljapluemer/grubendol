// What a card, a link's label and a stub look like. Opening a card or label adds only what the graph doesn't show already.
import { createContext, useContext, type CSSProperties, type ReactNode } from 'react'
import { ChevronDown, ChevronUp, ExternalLink, Minus, Plus } from 'lucide-react'
import { BaseEdge, EdgeLabelRenderer, Handle, Position, type Edge, type EdgeProps, type Node, type NodeProps } from '@xyflow/react'
import type { Card as Record, Contribution, Hyperedge, Kind, Link as LinkRecord } from './model.ts'
import type { Range } from './weigh.ts'
import type { Joint, Stated, Surroundings } from './store.ts'
import type { Route } from './route.ts'
import type { Side } from './stub.ts'
import { addressOf } from './source.ts'
import { useTint } from './tint.ts'
import { Visual } from './Visual.tsx'

/** How many cards linked to this one aren't shown, and whether some are only shown because it was unfolded. */
export type Stub = { side: Side; more: number; unfolded: boolean }
export type CardNode = Node<{ record: Record; open: boolean; middle: boolean; height?: number; stub?: Stub }, 'card'>
export type LinkEdge = Edge<{ joint: Joint; open: boolean; tint?: string; route?: Route; look: string }, 'link'>

type Graph = { known: Surroundings; hover: (id?: string) => void; toggle: (id: string) => void; unfold: (id: string) => void; fold: (id: string) => void }
export const GraphContext = createContext<Graph>(undefined!)
export const useGraph = () => useContext(GraphContext)

export function Card({ data: { record, middle, open, stub, height } }: NodeProps<CardNode>) {
  const { known } = useGraph(), { id } = record
  const stated = known.stated.get(id) ?? [], evidence = known.evidence.has(id), range = known.ranges.get(id)
  const visual = stated.find((s) => s.record.visual)?.record.visual
  return <article className={`card ${record.type === 'question' ? 'question' : evidence ? 'evidence' : 'claim'} ${middle ? 'middle' : ''}`}>
    {visual && <Visual name={visual} />}
    {/* Other questions move to the middle instead of opening. */}
    {record.type === 'question' && !middle ? <button>{record.text}</button> : <><Toggle id={id} open={open} /><p className="text">{record.text}</p></>}
    {range && (open || !evidence) && <Likely range={range} open={open} />}
    {open && !range && record.type === 'assertion' && <p className="quiet">Too much hangs together here to work out how likely this is.</p>}
    {!open && stated.length > 0 && <p className="quiet">{evidence ? '' : 'Stated by '}{[...new Set(stated.map((s) => s.source.title))].join('; ')}</p>}
    {open ? <Details record={record} stated={stated} /> : <Dots of={[id, ...stated.flatMap((s) => [s.record.id, s.source.id])]} />}
    {stub && <Stubs id={id} stub={stub} height={height} />}
    {/* React Flow needs these to attach links. Where a link really ends is worked out in route.ts. */}
    <Handle type="source" position={Position.Top} isConnectable={false} />
    <Handle type="target" position={Position.Top} isConnectable={false} />
  </article>
}

/** Where a claim lies between certainly false and certainly true. The bar is as wide as this is uncertain. */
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

const useJudgements = (of: string[]) => { const { known } = useGraph(); return [...new Set(of)].flatMap((id) => known.judgements.get(id) ?? []) }

/** Each dot is a judgement of one of these records, in that judgement's colour. */
export function Dots({ of }: { of: string[] }) {
  const tint = useTint(), all = useJudgements(of)
  if (!all.length) return null
  return <span className="dots" role="img" aria-label={`Judgements: ${all.map((a) => a.text).join('. ')}`} title={all.map((a) => a.text).join('\n')}>
    {all.map((a) => <i key={a.id} style={{ background: tint('assertion', a.text) }} />)}
  </span>
}

const MEANS: { [K in Kind]: string } = {
  states: 'If the source is sound, this is true.', answers: 'This is a possible answer. Others may be true as well.',
  implies: 'If all it starts from is true, so is what it leads to.', contradicts: 'If all it starts from is true, what it leads to is not.',
  'at-most-one': 'No two of these are true together.', 'at-least-one': 'One or more of these is true.',
}

/** What only shows once a card or label is open. The judgements take the place of their dots. */
export function Details({ record, stated = [] }: { record: Record | LinkRecord | Hyperedge; stated?: Stated[] }) {
  const { known } = useGraph(), own = known.contributions.get(record.id) ?? []
  // Text in here can be selected, so dragging doesn't move the graph.
  return <div className="details nopan">
    {record.type === 'hyperedge' && <span>{MEANS[record.kind]}</span>}
    <Weight of={record.id} />
    <Count of={record.id} />
    <Judgements of={[record.id]} besides={own} />
    {stated.map(({ record: says, source }) => <section key={says.id}>
      <span className="quiet">{source.ids[0] && addressOf(source.ids[0])
        ? <a href={addressOf(source.ids[0])} target="_blank" rel="noreferrer">{source.title} <ExternalLink size={12} aria-hidden /></a> : source.title}{says.where && `, ${says.where}`}</span>
      {says.quote && <blockquote>{says.quote}</blockquote>}
      <Weight of={says.id} />
      <Judgements of={[says.id, source.id]} besides={own} />
    </section>)}
    <Contributions of={own} />
    {record.version > 1 && <span className="quiet">Version {record.version}</span>}
  </div>
}

/** What people think of how likely a hyperedge is to hold. */
function Weight({ of }: { of: string }) {
  const given = useGraph().known.weights.get(of)
  return given && <span className="quiet">Holds with a weight of {given.map((w) => w.toFixed(2)).join(', ')}{given.length > 1 && ` (${given.length} people)`}</span>
}

function Count({ of }: { of: string }) {
  const v = useGraph().known.verdicts.get(of)
  return v && <span className="quiet">{v.agree} agree, {v.disagree} disagree</span>
}

/** In words, each with the judgements of it underneath. */
function Judgements({ of, besides }: { of: string[]; besides: Contribution[] }) {
  const tint = useTint(), { known } = useGraph(), all = useJudgements(of)
  if (!all.length) return null
  return <ul aria-label="Judgements">
    {all.map((a) => <li key={a.id} style={{ borderColor: tint('assertion', a.text) }}>{a.text} <Count of={a.id} />
      {/* Most come with what they judge, and then the line below speaks for both. */}
      <Contributions of={(known.contributions.get(a.id) ?? []).filter((c) => !besides.includes(c))} />
      <Judgements of={[a.id]} besides={besides} /></li>)}
  </ul>
}

/** Who added something, when, and what they were after. */
function Contributions({ of }: { of: Contribution[] }) {
  return of.map((c) => <span key={c.id} className="quiet"><a href={`https://github.com/${c.author}`} target="_blank" rel="noreferrer">{c.author}</a>, {c.created.slice(0, 10)}: {c.context}</span>)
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
    <button aria-expanded={open} title={open ? 'Hide details' : 'Show details'} onClick={() => toggle(id)}>{label}{!open && <Dots of={[record.id]} />}</button>
    {open && <Details record={record} />}
  </div>
}
