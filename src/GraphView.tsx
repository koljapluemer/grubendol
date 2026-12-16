// Draws one question's neighbourhood. React Flow does the drawing, zooming and panning, layout.ts says where cards go.
import { useEffect, useMemo, useState } from 'react'
import {
  BaseEdge, Controls, Handle, MarkerType, Position, ReactFlow, useInternalNode, useNodesInitialized, useNodesState, useReactFlow,
  type Edge, type EdgeProps, type InternalNode, type Node, type NodeProps,
} from '@xyflow/react'
import type { Assertion, Primitive, Relationship } from './model.ts'
import type { Neighbourhood } from './store.ts'
import { radial, type Point } from './layout.ts'
import { useTint } from './tint.ts'

type CardNode = Node<{ record: Primitive; middle: boolean; assertions: Assertion[] }, 'card'>
type LinkEdge = Edge<{ attached: number; tint?: string }, 'link'>

function Card({ data: { record, middle, assertions } }: NodeProps<CardNode>) {
  const tint = useTint()
  return <article className={`card ${record.type} ${middle ? 'middle' : ''}`}>
    <button>{record.text}</button>
    {record.type === 'evidence' && <p className="quiet">{record.source.title}</p>}
    {assertions.length > 0 && <p className="dots" role="img" aria-label={`Assertions: ${assertions.map((a) => a.text).join('. ')}`} title={assertions.map((a) => a.text).join('\n')}>
      {assertions.map((a) => <i key={a.id} style={{ background: tint('assertion', a.text) }} />)}
    </p>}
    {/* React Flow needs these to attach links. Where a link really ends is worked out in Link. */}
    <Handle type="source" position={Position.Top} isConnectable={false} />
    <Handle type="target" position={Position.Top} isConnectable={false} />
  </article>
}

const centerOf = (n: InternalNode): Point => ({
  x: n.internals.positionAbsolute.x + (n.measured.width ?? 0) / 2,
  y: n.internals.positionAbsolute.y + (n.measured.height ?? 0) / 2,
})

/** Where the line from the middle of a card towards a point leaves the card. */
function border(n: InternalNode, toward: Point): Point {
  const c = centerOf(n), dx = toward.x - c.x, dy = toward.y - c.y
  const t = Math.min(dx ? (n.measured.width ?? 0) / 2 / Math.abs(dx) : Infinity, dy ? (n.measured.height ?? 0) / 2 / Math.abs(dy) : Infinity, 1)
  return { x: c.x + dx * t, y: c.y + dy * t }
}

function Link({ id, source, target, label, markerEnd, data }: EdgeProps<LinkEdge>) {
  const [from, to] = [useInternalNode(source), useInternalNode(target)]
  if (!from || !to) return null
  const [a, b] = [border(from, centerOf(to)), border(to, centerOf(from))]
  return <BaseEdge id={id} path={`M${a.x} ${a.y}L${b.x} ${b.y}`} markerEnd={markerEnd} interactionWidth={16}
    style={{ stroke: data?.tint }} labelStyle={{ fill: data?.tint }}
    label={data?.attached ? `${label} (${data.attached})` : label} labelX={(a.x + b.x) / 2} labelY={(a.y + b.y) / 2}
    labelBgPadding={[5, 2]} labelBgBorderRadius={4} />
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
  const [places, setPlaces] = useState<Map<string, Point>>()
  const [hovered, setHovered] = useState<string>()
  const { getInternalNode, fitView } = useReactFlow()

  // Cards are as tall as their text, so they are drawn invisibly first and placed once their sizes are known.
  const measured = useNodesInitialized()
  useEffect(() => {
    if (!measured) return
    let current = true
    radial(hood, (id) => {
      const { width = 0, height = 0 } = getInternalNode(id)!.measured
      return { width, height }
    }).then((p) => { if (current) setPlaces(p) }, (e) => console.error('Layout failed', e))
    return () => { current = false }
  }, [measured, hood, getInternalNode])
  useEffect(() => { if (places) requestAnimationFrame(() => void fitView({ padding: '32px' })) }, [places, fitView])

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
    data: { attached: (hood.assertions.get(r.id)?.length ?? 0) + (hood.reasons.get(r.id) ?? 0), tint: tint('label', r.label) },
    markerEnd: { type: MarkerType.ArrowClosed, width: 18, height: 18, color: tint('label', r.label) },
  }))
  return <ReactFlow<CardNode, LinkEdge> className={places ? '' : 'measuring'}
    nodes={nodes.map((n) => ({ ...n, position: places?.get(n.id) ?? n.position, className: `${look(n.id)} ${n.id === selected ? 'open' : ''}` }))} edges={edges}
    nodeTypes={nodeTypes} edgeTypes={edgeTypes} onNodesChange={onNodesChange}
    onNodeClick={(_, n) => onOpen(n.id, n.data.record.type === 'question')} onEdgeClick={(_, e) => onOpen(e.id, false)} onPaneClick={onClose}
    onNodeMouseEnter={(_, n) => setHovered(n.id)} onNodeMouseLeave={() => setHovered(undefined)}
    onEdgeMouseEnter={(_, e) => setHovered(e.id)} onEdgeMouseLeave={() => setHovered(undefined)}
    nodesDraggable={false} nodesConnectable={false} nodesFocusable={false} elementsSelectable={false}
    minZoom={0.02} maxZoom={2}>
    <Controls showInteractive={false} />
  </ReactFlow>
}
