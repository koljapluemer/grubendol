import react from '@vitejs/plugin-react'
import { resolve } from 'node:path'
import { defineConfig } from 'vite'
import { graphData } from './tools/plugin.ts'

export default defineConfig({ plugins: [react(), graphData(resolve(import.meta.dirname, 'data'))] })
