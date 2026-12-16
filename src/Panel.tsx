// Everything about one record: what it says, how people judge it, and what it is linked to.
import { useEffect, useState } from 'react'
import type { Primitive } from './model.ts'
import type { Around, Discussed, Link, Store } from './store.ts'
import { useTint } from './tint.ts'

type Open = (id: string, isQuestion: boolean) => void

const sentence = ({ relationship, from, to }: Link): string =>
  `“${from.text}” ${relationship.label} “${'relationship' in to ? sentence(to) : to.text}”`

function Go({ to, onOpen }: { to: Primitive | Link; onOpen: Open }) {
  if ('relationship' in to) return <button className="go" onClick={() => onOpen(to.relationship.id, false)}>{sentence(to)}</button>
  return <button className={`go ${to.type}`} onClick={() => onOpen(to.id, to.type === 'question')}>{to.text}</button>
}

export function Panel({ store, id, onOpen, onClose }: { store: Store; id: string; onOpen: Open; onClose: () => void }) {
  const tint = useTint()
  const [around, setAround] = useState<Around>()
  useEffect(() => {
    let current = true
    void store.around(id).then((a) => { if (current) setAround(a) })
    return () => { current = false }
  }, [store, id])
  if (!around) return null
  const { record, itself, links, discussion } = around

  return <aside className="panel" aria-label="Details">
    <button className="close" aria-label="Close" onClick={onClose}>×</button>
    <p className="quiet kind">{record.type}</p>
    {itself
      ? <div className="sentence"><Go to={itself.from} onOpen={onOpen} /><b style={{ color: tint('label', itself.relationship.label) }}>{itself.relationship.label}</b><Go to={itself.to} onOpen={onOpen} /></div>
      : <h2>{(record as Primitive).text}</h2>}
    {record.type === 'evidence' && <>
      <p>{record.source.url ? <a href={record.source.url} target="_blank" rel="noreferrer">{record.source.title}</a> : record.source.title}</p>
      {record.quote && <blockquote>{record.quote}</blockquote>}
    </>}
    {record.type === 'assertion' && <p><button className="label" onClick={() => onOpen(record.target, false)}>Show what this is about</button></p>}

    {discussion.length > 0 && <><h3>Assertions</h3><Discussion items={discussion} onOpen={onOpen} /></>}

    {links.length > 0 && <>
      <h3>{itself ? 'Reasons' : 'Relationships'}</h3>
      <ul>{links.map(({ relationship: r, from, to }) => {
        const label = (text: string) => <button className="label" style={{ color: tint('label', r.label) }} onClick={() => onOpen(r.id, false)}>{text}</button>
        return <li key={r.id}>
          {from.id === record.id ? <>{label(`This ${r.label}`)}<Go to={to} onOpen={onOpen} /></> : <><Go to={from} onOpen={onOpen} />{label(`${r.label} this`)}</>}
        </li>
      })}</ul>
    </>}
    <p className="quiet meta">By {record.author.replace(/^\w+\//, '')}, {record.created.slice(0, 10)}{record.version > 1 && `, version ${record.version}`}</p>
  </aside>
}

function Discussion({ items, onOpen }: { items: Discussed[]; onOpen: Open }) {
  const tint = useTint()
  return <ul className="discussion">
    {items.map(({ assertion, agree, disagree, reasons, replies }) => <li key={assertion.id} style={{ borderColor: tint('assertion', assertion.text) }}>
      <button className="judgement" onClick={() => onOpen(assertion.id, false)}>{assertion.text}</button>
      {agree + disagree > 0 && <p className="quiet">{agree} agree, {disagree} disagree</p>}
      {reasons.map((r) => r.from.id !== assertion.id && <Go key={r.relationship.id} to={r.from} onOpen={onOpen} />)}
      {replies.length > 0 && <Discussion items={replies} onOpen={onOpen} />}
    </li>)}
  </ul>
}
