// The broad questions to start from, or one question at a time. The language and the question are in the URL, so the browser's back button and shared links work.
import { useEffect, useMemo, useState } from 'react'
import { ReactFlowProvider } from '@xyflow/react'
import type { Data, Phrase, Question } from './model.ts'
import type { EntryPoint } from './entry.ts'
import { addressOf, LANG, placeAt, PREVIEW, previewOf, type Place } from './address.ts'
import { ENGLISH, languagesOf, langOf, NAME, titled } from './language.ts'
import { MemoryStore, type Found, type Neighbourhood, type Store } from './store.ts'
import { InWords, Language, nameOfLang, plain } from './Text.tsx'
import { GraphView } from './GraphView.tsx'
import { Phrases } from './tint.ts'

const BASE = import.meta.env.BASE_URL
const placeOf = (path: string) => (path.startsWith(BASE) ? placeAt(path.slice(BASE.length)) : undefined)
const hrefOf = (place: Place) => BASE + addressOf(place)
/** Moves on without loading everything again. */
const go = (place: Place) => { history.pushState(null, '', hrefOf(place)); dispatchEvent(new PopStateEvent('popstate')) }

/** The page that the URL names, as it changes. Links to other pages of the graph open within this one. */
function usePlace(): Place {
  const [path, setPath] = useState(location.pathname)
  useEffect(() => {
    const read = () => setPath(location.pathname)
    const click = (e: MouseEvent) => {
      const a = (e.target as Element).closest('a')
      const to = a && !a.target && a.origin === location.origin && !e.button && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey && placeOf(a.pathname)
      if (to) { e.preventDefault(); go(to) }
    }
    addEventListener('popstate', read)
    addEventListener('click', click)
    return () => { removeEventListener('popstate', read); removeEventListener('click', click) }
  }, [])
  return useMemo(() => placeOf(path) ?? { lang: ENGLISH }, [path])
}

/** The languages this browser asks for, without regions, best first. */
const ASKED = navigator.languages.map((l) => l.split('-')[0].toLowerCase())

export function App({ data }: { data: Data }) {
  const languages = useMemo(() => languagesOf(data), [data])
  const { lang, question } = usePlace()
  const store = useMemo(() => new MemoryStore(data, [lang, ...ASKED]), [data, lang])
  const choose = (l: string) => { localStorage.setItem(LANG, l); go({ lang: l, question }) }
  useEffect(() => { document.documentElement.lang = lang }, [lang])
  return <Language value={lang}>
    {/* Everything is placed by the size of its text, so another language starts afresh. */}
    <Page key={lang} store={store} languages={languages} lang={lang} questionId={question} onLang={choose} />
  </Language>
}

function Page({ store, languages, lang, questionId, onLang }: { store: Store; languages: string[]; lang: string; questionId?: string; onLang: (lang: string) => void }) {
  /** undefined while loading, null if there is no such question. */
  const [hood, setHood] = useState<Neighbourhood | null>()
  const [phrases, setPhrases] = useState<Map<string, Phrase>>()
  useEffect(() => void store.phrases().then(setPhrases), [store])

  useEffect(() => {
    let current = true
    setHood(undefined)
    if (questionId) void store.neighbourhood(questionId).then((found) => { if (current) setHood(found ?? null) })
    return () => { current = false }
  }, [store, questionId])

  useEffect(() => { document.title = hood ? titled(plain({ card: hood.question, sources: hood.sources })) : NAME }, [hood])

  if (!phrases) return null
  return <Phrases value={phrases}>
    <header><a className="home" href={hrefOf({ lang })}>Start</a><Search store={store} onFound={(question) => go({ lang, question })} />
      {languages.length > 1 && <select className="languages" aria-label="Language of the texts" title="Language of the texts" value={lang} onChange={(e) => onLang(e.target.value)}>
        {languages.map((l) => <option key={l} value={l} lang={l}>{nameOfLang(l)}</option>)}
      </select>}
    </header>
    <main>
      {!questionId && <Start store={store} lang={lang} />}
      {hood && <ReactFlowProvider key={hood.question.id}>
        <GraphView store={store} hood={hood} onMove={(question) => go({ lang, question })} />
      </ReactFlowProvider>}
      {hood === null && <p className="empty">There is no question here. Search for one above.</p>}
    </main>
  </Phrases>
}

const BROAD = 12

/** The broad questions, with those that lead into them underneath. */
function Start({ store, lang }: { store: Store; lang: string }) {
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
        <a className="entry" href={hrefOf({ lang, question: question.id })}>
          {/* Without a build there is no picture, and the question does without. */}
          <img src={BASE + previewOf({ lang: langOf(question), question: question.id })} width={PREVIEW.width} height={PREVIEW.height} alt="" loading="lazy" onError={(e) => { e.currentTarget.hidden = true }} />
          <span className="card question middle">{name(question)}</span>
        </a>
        <p className="quiet">{beneath.length === 1 ? '1 question leads' : `${beneath.length} questions lead`} into this one{beneath.length > under.length ? ', these directly' : ''}</p>
        <ul className="under">
          {under.map((q) => <li key={q.id}><a className="card question" href={hrefOf({ lang, question: q.id })}>{name(q)}</a></li>)}
        </ul>
      </li>)}
    </ul>
  </div>
}

const SHOWN = 20

function Search({ store, onFound }: { store: Store; onFound: (questionId: string) => void }) {
  const [text, setText] = useState('')
  const [open, setOpen] = useState(false)
  const [{ found, sources }, setFound] = useState<Found<Question>>({ found: [], sources: new Map() })
  useEffect(() => {
    let current = true
    if (open) void store.searchQuestions(text, SHOWN).then((f) => { if (current) setFound(f) })
    return () => { current = false }
  }, [store, text, open])

  const go = (q: Question) => { onFound(q.id); setText(''); setOpen(false) }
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
