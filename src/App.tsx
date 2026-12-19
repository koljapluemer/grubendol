// The broad questions to start from, or one question at a time. Its id is in the URL, so the browser's back button and shared links work.
import { useEffect, useMemo, useState } from 'react'
import { ReactFlowProvider } from '@xyflow/react'
import type { Data, Phrase, Question } from './model.ts'
import type { EntryPoint } from './entry.ts'
import { languagesOf } from './language.ts'
import { MemoryStore, type Found, type Neighbourhood, type Store } from './store.ts'
import { InWords, Language, nameOfLang } from './Text.tsx'
import { GraphView } from './GraphView.tsx'
import { Phrases } from './tint.ts'

const idInUrl = () => location.hash.slice(1)

/** The languages this browser asks for, without regions, best first. */
const ASKED = navigator.languages.map((l) => l.split('-')[0].toLowerCase())
const LANG = 'lang'

export function App({ data }: { data: Data }) {
  const languages = useMemo(() => languagesOf(data), [data])
  const [lang, setLang] = useState(() => [localStorage.getItem(LANG), ...ASKED].find((l) => l && languages.includes(l)) ?? languages[0])
  const store = useMemo(() => new MemoryStore(data, [lang, ...ASKED]), [data, lang])
  const choose = (l: string) => { localStorage.setItem(LANG, l); setLang(l) }
  return <Language value={lang}>
    {/* Everything is placed by the size of its text, so another language starts afresh. */}
    <Page key={lang} store={store} languages={languages} lang={lang} onLang={choose} />
  </Language>
}

function Page({ store, languages, lang, onLang }: { store: Store; languages: string[]; lang: string; onLang: (lang: string) => void }) {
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
    if (questionId) void store.neighbourhood(questionId).then((found) => { if (current) setHood(found ?? null) })
    return () => { current = false }
  }, [store, questionId])

  if (!phrases) return null
  return <Phrases value={phrases}>
    <header><a className="home" href="#">Start</a><Search store={store} />
      {languages.length > 1 && <select className="languages" aria-label="Language of the texts" title="Language of the texts" value={lang} onChange={(e) => onLang(e.target.value)}>
        {languages.map((l) => <option key={l} value={l} lang={l}>{nameOfLang(l)}</option>)}
      </select>}
    </header>
    <main>
      {!questionId && <Start store={store} />}
      {hood && <ReactFlowProvider key={hood.question.id}>
        <GraphView store={store} hood={hood} onMove={(id) => { location.hash = id }} />
      </ReactFlowProvider>}
      {hood === null && <p className="empty">There is no question here. Search for one above.</p>}
    </main>
  </Phrases>
}

const BROAD = 12

/** The broad questions, with those that lead into them underneath. */
function Start({ store }: { store: Store }) {
  const [found, setFound] = useState<Found<EntryPoint>>()
  useEffect(() => {
    let current = true
    void store.entryPoints(BROAD).then((f) => { if (current) setFound(f) })
    return () => { current = false }
  }, [store])
  if (!found) return null
  const name = (q: Question) => <InWords card={q} sources={found.sources} />
  return <div className="start">
    <h1>Where to start</h1>
    <p className="quiet">Broad questions: others lead into them. Search above for any other question.</p>
    {!found.found.length && <p className="empty">No question leads into another yet.</p>}
    <ul className="broad">
      {found.found.map(({ question, beneath, under }) => <li key={question.id}>
        <a className="card question middle" href={`#${question.id}`}>{name(question)}</a>
        <p className="quiet">{beneath.length === 1 ? '1 question leads' : `${beneath.length} questions lead`} into this one{beneath.length > under.length ? ', these directly' : ''}</p>
        <ul className="under">
          {under.map((q) => <li key={q.id}><a className="card question" href={`#${q.id}`}>{name(q)}</a></li>)}
        </ul>
      </li>)}
    </ul>
  </div>
}

const SHOWN = 20

function Search({ store }: { store: Store }) {
  const [text, setText] = useState('')
  const [open, setOpen] = useState(false)
  const [{ found, sources }, setFound] = useState<Found<Question>>({ found: [], sources: new Map() })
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
      {found.map((q) => <li key={q.id}><button type="button" onClick={() => go(q)}><InWords card={q} sources={sources} /></button></li>)}
      {!found.length && <li className="quiet">No question contains all of these words</li>}
      {found.length === SHOWN && <li className="quiet">There may be more. Add a word to narrow it down.</li>}
    </ul>}
  </form>
}
