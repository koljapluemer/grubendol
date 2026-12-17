import { createRoot } from 'react-dom/client'
import contributions from '../data/contributions.jsonl?raw'
import phrases from '../data/phrases.jsonl?raw'
import seed from '../data/seed.jsonl?raw'
import { App } from './App.tsx'
import { parseEntries } from './model.ts'
import { MemoryStore } from './store.ts'
import '@xyflow/react/dist/style.css'
import './style.css'

createRoot(document.querySelector('#app')!).render(<App store={new MemoryStore([contributions, phrases, seed].flatMap(parseEntries))} />)
