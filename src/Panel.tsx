// Everything about one record: what it says, what it is linked to, and what people assert about it.
import { useEffect, useState } from 'react'
import type { Primitive } from './model.ts'
import type { Around, Discussed, Store } from './store.ts'

type Open = (id: string, isQuestion: boolean) => void

export function Panel({ store, id, onOpen, onClose }: { store: Store; id: string; onOpen: Open; onClose: () => void }) {
  const [around, setAround] = useState<Around>()
  useEffect(() => {
    let current = true
    void store.around(id).then((a) => { if (current) setAround(a) })
    return () => { current = false }
  }, [store, id])
  if (!around) return null
  const { record, links, discussion } = around
  const Go = ({ to }: { to: Primitive }) => <button className={`go ${to.type}`} onClick={() => onOpen(to.id, to.type === 'question')}>{to.text}</button>

  return <aside className="panel" aria-label="Details">
    <button className="close" aria-label="Close" onClick={onClose}>×</button>
    <p className="quiet kind">{record.type}</p>
    {record.type === 'relationship'
      ? <div className="sentence"><Go to={links[0].from} /><b>{record.label}</b><Go to={links[0].to} /></div>
      : <h2>{record.text}</h2>}
    {record.type === 'evidence' && <>
      <p>{record.source.url ? <a href={record.source.url} target="_blank" rel="noreferrer">{record.source.title}</a> : record.source.title}</p>
      {record.quote && <blockquote>{record.quote}</blockquote>}
    </>}
    {record.type === 'assertion' && <p><button className="label" onClick={() => onOpen(record.target, false)}>Show what this is about</button></p>}

    {discussion.length > 0 && <><h3>Assertions</h3><Discussion items={discussion} onOpen={onOpen} /></>}

    {record.type !== 'relationship' && links.length > 0 && <>
      <h3>Relationships</h3>
      <ul>{links.map(({ relationship: r, from, to }) => <li key={r.id}>
        {from.id === record.id
          ? <><button className="label" onClick={() => onOpen(r.id, false)}>This {r.label}</button><Go to={to} /></>
          : <><Go to={from} /><button className="label" onClick={() => onOpen(r.id, false)}>{r.label} this</button></>}
      </li>)}</ul>
    </>}
    <p className="quiet meta">By {record.author.replace(/^\w+\//, '')}, {record.created.slice(0, 10)}{record.version > 1 && `, version ${record.version}`}</p>
  </aside>
}

const Discussion = ({ items, onOpen }: { items: Discussed[]; onOpen: Open }) => <ul className="discussion">
  {items.map(({ assertion, agree, disagree, replies }) => <li key={assertion.id}>
    <button onClick={() => onOpen(assertion.id, false)}>{assertion.text}</button>
    {agree + disagree > 0 && <p className="quiet">{agree} agree, {disagree} disagree</p>}
    {replies.length > 0 && <Discussion items={replies} onOpen={onOpen} />}
  </li>)}
</ul>
