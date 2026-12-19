import { createRoot } from 'react-dom/client'
import data from 'virtual:graph-data'
import { App } from './App.tsx'
import '@xyflow/react/dist/style.css'
import './style.css'

createRoot(document.querySelector('#app')!).render(<App data={data} />)
