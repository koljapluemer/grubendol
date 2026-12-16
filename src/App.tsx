// One question at a time. Its id is in the URL, so the browser's back button and shared links work.
import { useEffect, useState } from 'react'
import { ReactFlowProvider } from '@xyflow/react'
import type { Phrase, Question } from './model.ts'
import type { Neighbourhood, Store } from './store.ts'
import { GraphView } from './GraphView.tsx'
import { Phrases } from './tint.ts'

const idInUrl = () => location.hash.slice(1)

export function App({ store }: { store: Store }) {
  const [questionId, setQuestionId] = useState(idInUrl)
  /** undefined while loading, null if there is no such question. */
  const [hood, setHood] = useState<Neighbourhood | null>()
  const [phrases, setPhrases] = useState<Map<string, Phrase>>()
  useEffect(() => void store.phrases().then(setPhrases), [store])

  useEffect(() => {
    const read = () => setQuestionId(idInUrl())
    addEventListener('hashchange', read)
    return () => removeEventListener('hashchange', read)
  }, [])

  useEffect(() => {
    let current = true
    setHood(undefined)
    void (async () => {
      const id = questionId || (await store.searchQuestions('', 1))[0]?.id
      const found = id ? await store.neighbourhood(id) : undefined
      if (current) setHood(found ?? null)
    })()
    return () => { current = false }
  }, [store, questionId])

  if (!phrases) return null
  return <Phrases value={phrases}>
    <header><Search store={store} /></header>
    <main>
      {hood && <ReactFlowProvider key={hood.question.id}>
        <GraphView store={store} hood={hood} onMove={(id) => { location.hash = id }} />
      </ReactFlowProvider>}
      {hood === null && <p className="empty">There is no question here. Search for one above.</p>}
    </main>
  </Phrases>
}

const SHOWN = 20

function Search({ store }: { store: Store }) {
  const [text, setText] = useState('')
  const [open, setOpen] = useState(false)
  const [found, setFound] = useState<Question[]>([])
  useEffect(() => {
    let current = true
    if (open) void store.searchQuestions(text, SHOWN).then((f) => { if (current) setFound(f) })
    return () => { current = false }
  }, [store, text, open])

  const go = (q: Question) => { location.hash = q.id; setText(''); setOpen(false) }
  return <form className="search" onSubmit={(e) => { e.preventDefault(); if (found[0]) go(found[0]) }}
    onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false) }}>
    <input type="search" aria-label="Search questions" placeholder="Search questions" value={text}
      onFocus={() => setOpen(true)} onChange={(e) => { setText(e.target.value); setOpen(true) }} />
    {open && <ul>
      {found.map((q) => <li key={q.id}><button type="button" onClick={() => go(q)}>{q.text}</button></li>)}
      {!found.length && <li className="quiet">No question contains all of these words</li>}
      {found.length === SHOWN && <li className="quiet">There may be more. Add a word to narrow it down.</li>}
    </ul>}
  </form>
}
