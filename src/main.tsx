import { createRoot } from 'react-dom/client'
import data from 'virtual:graph-data'
import { App } from './App.tsx'
import '@xyflow/react/dist/style.css'
import './style.css'

// How tools/previews.ts asks for pages: with nothing that can only be clicked.
if (new URLSearchParams(location.search).has('preview')) document.documentElement.classList.add('preview')

createRoot(document.querySelector('#app')!).render(<App data={data} />)
