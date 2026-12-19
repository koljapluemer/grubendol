// What a card, a link's label and a stub look like. Opening a card or label adds only what the graph doesn't show already.
import { createContext, useContext, type CSSProperties, type ReactNode } from 'react'
import { ChevronDown, ChevronUp, Minus, Plus } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { BaseEdge, EdgeLabelRenderer, Handle, Position, type Edge, type EdgeProps, type Node, type NodeProps } from '@xyflow/react'
import type { Card as Record, Change, Hyperedge, Link as LinkRecord } from './model.ts'
import type { Range } from './weigh.ts'
import type { Joint, Surroundings } from './store.ts'
import type { Route } from './route.ts'
import type { Side } from './stub.ts'
import { InWords, Text } from './Text.tsx'

/** How many cards linked to this one aren't shown, and whether some are only shown because it was unfolded. */
export type Stub = { side: Side; more: number; unfolded: boolean }
export type CardNode = Node<{ record: Record; open: boolean; middle: boolean; height?: number; stub?: Stub }, 'card'>
export type LinkEdge = Edge<{ joint: Joint; open: boolean; tint?: string; route?: Route; look: string }, 'link'>

type Graph = { known: Surroundings; hover: (id?: string) => void; toggle: (id: string) => void; unfold: (id: string) => void; fold: (id: string) => void }
export const GraphContext = createContext<Graph>(undefined!)
export const useGraph = () => useContext(GraphContext)

export function Card({ data: { record, middle, open, stub, height } }: NodeProps<CardNode>) {
  const { known } = useGraph(), { t } = useTranslation(), { id } = record
  const evidence = known.evidence.has(id), range = known.ranges.get(id)
  return <article className={`card ${record.type === 'question' ? 'question' : evidence ? 'evidence' : 'assertion'} ${middle ? 'middle' : ''}`}>
    {/* Other questions move to the middle instead of opening. */}
    {record.type === 'question' && !middle ? <button><InWords card={record} sources={known.sources} /></button> : <><Toggle id={id} open={open} /><p className="text"><Text card={record} sources={known.sources} /></p></>}
    {range && (open || !evidence) && <Likely range={range} open={open} />}
    {open && !range && record.type === 'assertion' && <p className="quiet">{t('card.tooConnected')}</p>}
    {open && <Details record={record} />}
    {stub && <Stubs id={id} stub={stub} height={height} />}
    {/* React Flow needs these to attach links. Where a link really ends is worked out in route.ts. */}
    <Handle type="source" position={Position.Top} isConnectable={false} />
    <Handle type="target" position={Position.Top} isConnectable={false} />
  </article>
}

/** Where an assertion lies between certainly false and certainly true. The bar is as wide as this is uncertain. */
function Likely({ range: { low, high }, open }: { range: Range; open: boolean }) {
  const words = useTranslation().t('card.likely', { low, high })
  return <div className="likely" title={words}>
    <span className="scale" role="img" aria-label={words}><i style={{ left: `${low * 100}%`, width: `max(${(high - low) * 100}%, 3px)` }} /></span>
    {open && <span className="quiet">{words}</span>}
  </div>
}

function Toggle({ id, open }: { id: string; open: boolean }) {
  const { toggle } = useGraph(), { t } = useTranslation()
  const name = t(open ? 'card.close' : 'card.open')
  const Icon = open ? ChevronUp : ChevronDown
  return <button className="toggle" aria-expanded={open} aria-label={name} title={name} onClick={() => toggle(id)}><Icon size={16} aria-hidden /></button>
}

function Stubs({ id, stub: { side, more, unfolded }, height }: { id: string; stub: Stub; height?: number }) {
  const { unfold, fold } = useGraph(), { t } = useTranslation()
  if (!more && !unfolded) return null
  const name = t('card.unfold', { count: more })
  return <span className={`stub ${side}`} style={{ '--height': `${height}px` } as CSSProperties} onClick={(e) => e.stopPropagation()}>
    {more > 0 && <button aria-label={name} title={name} onClick={() => unfold(id)}><Plus size={12} aria-hidden />{more}</button>}
    {unfolded && <button aria-label={t('card.fold')} title={t('card.fold')} onClick={() => fold(id)}><Minus size={12} aria-hidden /></button>}
  </span>
}

/** What only shows once a card or label is open. */
export function Details({ record }: { record: Record | LinkRecord | Hyperedge }) {
  const { known } = useGraph(), { t } = useTranslation(), own = known.history.get(record.id) ?? []
  // Text in here can be selected, so dragging doesn't move the graph.
  return <div className="details nopan">
    {record.type === 'hyperedge' && <span>{t(`means.${record.kind}`)}</span>}
    <Rated of={record.id} />
    <History of={own} />
  </div>
}

/** What each person gives it, from 0 to 1. */
function Rated({ of }: { of: string }) {
  const given = useGraph().known.ratings.get(of), { t } = useTranslation()
  return given && <span className="quiet">{t('card.rated', { ratings: given.map((value) => t('card.rating', { value })).join(' · ') })}</span>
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
  const { hover, toggle } = useGraph(), { t } = useTranslation()
  return <div className={`badge ${look} ${open ? 'open' : ''}`} data-link={id} style={style} onMouseEnter={() => hover(id)} onMouseLeave={() => hover()}>
    <button aria-expanded={open} title={t(open ? 'card.close' : 'card.open')} onClick={() => toggle(id)}>{label}</button>
    {open && <Details record={record} />}
  </div>
}
