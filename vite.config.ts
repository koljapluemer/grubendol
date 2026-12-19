import react from '@vitejs/plugin-react'
import { resolve } from 'node:path'
import { defineConfig } from 'vite'
import { graphData } from './tools/plugin.ts'

// Where the pages will be, such as "https://example.org/graph/". Shared links only show a picture if this is known.
const site = process.env.SITE_URL?.replace(/\/*$/, '/')

export default defineConfig({
  base: site ? new URL(site).pathname : '/',
  plugins: [react(), graphData(resolve(import.meta.dirname, 'data'), site)],
})
