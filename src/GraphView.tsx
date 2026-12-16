// Draws one question's neighbourhood. React Flow does the drawing, zooming and panning, layout.ts says where cards go.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import {
  BaseEdge, Controls, EdgeLabelRenderer, Handle, MarkerType, Position, ReactFlow, useNodesInitialized, useNodesState, useReactFlow,
  type Edge, type EdgeProps, type Node, type NodeProps,
} from '@xyflow/react'
import type { Assertion, Card as Record, Relationship } from './model.ts'
import type { Neighbourhood } from './store.ts'
import { radial, type Layout } from './layout.ts'
import type { Route } from './route.ts'
import { useTint } from './tint.ts'

type CardNode = Node<{ record: Record; middle: boolean; assertions: Assertion[] }, 'card'>
type LinkEdge = Edge<{ assertions: Assertion[]; tint?: string; route?: Route; look: string }, 'link'>

function Card({ data: { record, middle, assertions } }: NodeProps<CardNode>) {
  return <article className={`card ${record.type} ${middle ? 'middle' : ''}`}>
    <button>{record.text}</button>
    {record.type === 'evidence' && <p className="quiet">{record.source.title}</p>}
    <Dots assertions={assertions} />
    {/* React Flow needs these to attach links. Where a link really ends is worked out in route.ts. */}
    <Handle type="source" position={Position.Top} isConnectable={false} />
    <Handle type="target" position={Position.Top} isConnectable={false} />
  </article>
}

/** Each dot is an assertion about a card or link, in that assertion's colour. */
function Dots({ assertions }: { assertions: Assertion[] }) {
  const tint = useTint()
  if (!assertions.length) return null
  return <span className="dots" role="img" aria-label={`Assertions: ${assertions.map((a) => a.text).join('. ')}`} title={assertions.map((a) => a.text).join('\n')}>
    {assertions.map((a) => <i key={a.id} style={{ background: tint('assertion', a.text) }} />)}
  </span>
}

/** A link's label is a badge on top of all links, so that it's clear which one it belongs to. */
function Link({ id, label, markerEnd, data }: EdgeProps<LinkEdge>) {
  const { route, tint, assertions, look } = data!
  if (!route) return <EdgeLabelRenderer><Badge id={id} label={label} assertions={assertions} look={look} /></EdgeLabelRenderer>
  const { start, control, end, label: middle } = route
  return <>
    <BaseEdge id={id} path={`M${start.x} ${start.y}Q${control.x} ${control.y} ${end.x} ${end.y}`} markerEnd={markerEnd} interactionWidth={16} style={{ stroke: tint }} />
    <EdgeLabelRenderer>
      <Badge id={id} label={label} assertions={assertions} look={look} style={{ color: tint, transform: `translate(-50%, -50%) translate(${middle.x}px, ${middle.y}px)` }} />
    </EdgeLabelRenderer>
  </>
}

/** Labels are drawn outside their link, so they report hovering themselves. Otherwise moving onto a label would count as leaving the link. */
const Hover = createContext<(id?: string) => void>(() => {})

function Badge({ id, label, assertions, look, style }: { id: string; label: ReactNode; assertions: Assertion[]; look: string; style?: CSSProperties }) {
  const hover = useContext(Hover)
  return <div className={`badge ${look}`} data-link={id} style={style} onMouseEnter={() => hover(id)} onMouseLeave={() => hover()}>
    {label}<Dots assertions={assertions} />
  </div>
}

/** What the pointer rests on, a moment late. A pointer that only passes over a card, or through the gap between two,
 *  then doesn't light up and dim the whole graph each time. */
function useHovered(): [string | undefined, (id?: string) => void] {
  const [hovered, setHovered] = useState<string>()
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const hover = useCallback((id?: string) => {
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setHovered(id), id ? 60 : 150)
  }, [])
  useEffect(() => () => clearTimeout(timer.current), [])
  return [hovered, hover]
}

const nodeTypes = { card: Card }
const edgeTypes = { link: Link }

export function GraphView({ hood, selected, onOpen, onClose }: {
  hood: Neighbourhood; selected?: string; onOpen: (id: string, isQuestion: boolean) => void; onClose: () => void
}) {
  const [nodes, , onNodesChange] = useNodesState<CardNode>(hood.nodes.map((record) => ({
    id: record.id, type: 'card', position: { x: 0, y: 0 },
    data: { record, middle: record.id === hood.question.id, assertions: hood.assertions.get(record.id) ?? [] },
  })))
  const [layout, setLayout] = useState<Layout>()
  const view = useRef<HTMLDivElement>(null)
  const [hovered, hover] = useHovered()
  const [shown, setShown] = useState(false)
  const { getInternalNode, fitView } = useReactFlow()

  // Cards and labels are as large as their text, so they are drawn invisibly first and placed once their sizes are known.
  const measured = useNodesInitialized()
  useEffect(() => {
    if (!measured) return
    let current = true
    radial(hood, (id) => {
      const { width = 0, height = 0 } = getInternalNode(id)!.measured
      return { width, height }
    }, (id) => {
      const badge = view.current!.querySelector<HTMLElement>(`[data-link="${id}"]`)
      return { width: badge?.offsetWidth ?? 0, height: badge?.offsetHeight ?? 0 }
    }).then((l) => { if (current) setLayout(l) }, (e) => console.error('Layout failed', e))
    return () => { current = false }
  }, [measured, hood, getInternalNode])
  // The graph stays hidden until the view fits it, so that it doesn't first show for a moment at the wrong place and size.
  useEffect(() => {
    if (!layout) return
    let current = true
    const frame = requestAnimationFrame(() => void fitView({ padding: '32px' }).then(() => { if (current) setShown(true) }))
    return () => { current = false; cancelAnimationFrame(frame) }
  }, [layout, fitView])

  // Whatever is hovered or open stands out together with what it is linked to.
  const focus = hovered ?? selected
  const near = useMemo(() => {
    const on = new Set<string>()
    for (const r of hood.relationships) if ([r.id, r.from, r.to].includes(focus!)) for (const id of [r.id, r.from, r.to]) on.add(id)
    if (focus && hood.nodes.some((n) => n.id === focus)) on.add(focus)
    return on
  }, [hood, focus])
  const look = (id: string) => (near.size ? (near.has(id) ? 'near' : 'far') : '')

  // A belief's link to the question in the middle stands out, and links to other questions step back.
  const typeOf = useMemo(() => new Map(hood.nodes.map((n) => [n.id, n.type])), [hood])
  const weight = ({ from, to }: Relationship) => {
    const others = [from, to].filter((id) => id !== hood.question.id).map((id) => typeOf.get(id))
    if (others.includes('question')) return 'aside'
    return others.length === 1 && others[0] === 'belief' ? 'main' : ''
  }

  const tint = useTint()
  const edges = hood.relationships.map((r): LinkEdge => ({
    id: r.id, type: 'link', source: r.from, target: r.to, label: r.label, className: `${look(r.id)} ${weight(r)}`, focusable: false,
    data: { assertions: hood.assertions.get(r.id) ?? [], tint: tint('label', r.label),
      route: layout?.routes.get(r.id), look: `${look(r.id)} ${weight(r)}` },
    markerEnd: { type: MarkerType.ArrowClosed, width: 18, height: 18, color: tint('label', r.label) },
  }))
  return <Hover.Provider value={hover}><ReactFlow<CardNode, LinkEdge> ref={view} className={shown ? '' : 'measuring'} inert={!shown}
    nodes={nodes.map((n) => ({ ...n, position: layout?.boxes.get(n.id) ?? n.position, className: `${look(n.id)} ${n.id === selected ? 'open' : ''}` }))} edges={edges}
    nodeTypes={nodeTypes} edgeTypes={edgeTypes} onNodesChange={onNodesChange}
    onNodeClick={(_, n) => onOpen(n.id, n.data.record.type === 'question')} onEdgeClick={(_, e) => onOpen(e.id, false)} onPaneClick={onClose}
    onNodeMouseEnter={(_, n) => hover(n.id)} onNodeMouseLeave={() => hover()}
    onEdgeMouseEnter={(_, e) => hover(e.id)} onEdgeMouseLeave={() => hover()}
    nodesDraggable={false} nodesConnectable={false} nodesFocusable={false} elementsSelectable={false}
    minZoom={0.02} maxZoom={2}>
    <Controls showInteractive={false} />
  </ReactFlow></Hover.Provider>
}
