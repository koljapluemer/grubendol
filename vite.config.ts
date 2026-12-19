import react from '@vitejs/plugin-react'
import { resolve } from 'node:path'
import { defineConfig } from 'vite'
import { graphData } from './tools/plugin.ts'

// Where the pages will be. Shared links only show a picture if this is the real address.
const site = (process.env.SITE_URL ?? 'https://grubendol.koljasam.com').replace(/\/*$/, '/')

export default defineConfig({
  base: new URL(site).pathname,
  plugins: [react(), graphData(resolve(import.meta.dirname, 'data'), site)],
})
