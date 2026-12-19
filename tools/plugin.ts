// Gives the app what is in data/, and each source its page.
import { sep } from 'node:path'
import type { Plugin } from 'vite'
import type { Data } from '../src/model.ts'
import { historyOf, readData } from './data.ts'
import { sourcePages } from './pages.ts'

const ID = '\0graph-data'

export function graphData(dir: string): Plugin {
  const load = (): Data => { const { problems: _, ...data } = readData(dir); return { ...data, history: historyOf(dir) } }
  return {
    name: 'graph-data',
    resolveId: (id) => (id === 'virtual:graph-data' ? ID : undefined),
    load: (id) => (id === ID ? `export default JSON.parse(${JSON.stringify(JSON.stringify(load()))})` : undefined),
    async generateBundle() {
      for (const [key, source] of await sourcePages(load())) this.emitFile({ type: 'asset', fileName: `source/${key}.html`, source })
    },
    configureServer(server) {
      server.watcher.add(dir)
      server.watcher.on('all', (_, file) => {
        if (!file.startsWith(dir + sep)) return
        const known = server.moduleGraph.getModuleById(ID)
        if (known) server.moduleGraph.invalidateModule(known)
        server.ws.send({ type: 'full-reload' })
      })
      server.middlewares.use((req, res, next) => {
        const key = req.url?.match(/^\/source\/([a-z0-9-]+)\.html$/)?.[1]
        if (!key) return next()
        sourcePages(load()).then((pages) => {
          const page = pages.get(key)
          if (!page) return next()
          res.setHeader('content-type', 'text/html').end(page)
        }, next)
      })
    },
  }
}
