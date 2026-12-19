// Gives the app what is in data/, and each question and source its page.
import { createReadStream, existsSync, readFileSync } from 'node:fs'
import { join, sep } from 'node:path'
import type { Plugin, ResolvedConfig } from 'vite'
import { addressOf, placeAt } from '../src/address.ts'
import type { Data } from '../src/model.ts'
import { historyOf, readData } from './data.ts'
import { sourcePages } from './pages.ts'
import { filled, siteOf } from './site.ts'

const ID = '\0graph-data'

/** `site` is the full address that the pages will have, if it is known. */
export function graphData(dir: string, site?: string): Plugin {
  const load = (): Data => { const { problems: _, ...data } = readData(dir); return { ...data, history: historyOf(dir) } }
  let config: ResolvedConfig
  return {
    name: 'graph-data',
    configResolved(resolved) { config = resolved },
    resolveId: (id) => (id === 'virtual:graph-data' ? ID : undefined),
    load: (id) => (id === ID ? `export default JSON.parse(${JSON.stringify(JSON.stringify(load()))})` : undefined),
    generateBundle: {
      // After Vite has made index.html, which all pages are made from.
      order: 'post',
      async handler(_, bundle) {
        const data = load(), { places, pageOf, root, sitemap } = siteOf(data, site)
        const emit = (fileName: string, source: string) => this.emitFile({ type: 'asset', fileName, source })
        const index = bundle['index.html']
        if (index?.type !== 'asset') throw new Error('Vite made no index.html')
        const html = String(index.source)
        for (const place of places) emit(addressOf(place).replace(/\/$/, '/index.html'), filled(html, (await pageOf(place))!))
        index.source = root()
        const sources = await sourcePages(data, site)
        for (const [address, source] of sources) emit(address, source)
        if (site) {
          emit('sitemap.xml', sitemap([...sources.keys()]))
          emit('robots.txt', `User-agent: *\nAllow: /\nSitemap: ${site}sitemap.xml\n`)
        } else this.warn('SITE_URL is not set, so there are no preview images in shared links, no canonical addresses and no sitemap.')
      },
    },
    configureServer(server) {
      server.watcher.add(dir)
      server.watcher.on('all', (_, file) => {
        if (!file.startsWith(dir + sep)) return
        const known = server.moduleGraph.getModuleById(ID)
        if (known) server.moduleGraph.invalidateModule(known)
        server.ws.send({ type: 'full-reload' })
      })
      server.middlewares.use(async (req, res, next) => {
        try {
          const path = new URL(req.url!, 'http://localhost').pathname
          const address = path.startsWith(config.base) ? path.slice(config.base.length) : undefined
          const send = (html: string) => void res.setHeader('content-type', 'text/html').end(html)
          if (address === '') return send(siteOf(load(), site).root())
          if (address?.startsWith('source/')) {
            const page = (await sourcePages(load(), site)).get(address)
            if (page) return send(page)
          }
          const place = address === undefined ? undefined : placeAt(address), page = place && await siteOf(load(), site).pageOf(place)
          if (page) return send(await server.transformIndexHtml(req.url!, filled(readFileSync(join(config.root, 'index.html'), 'utf8'), page)))
          // The pictures of the last build, if there was one.
          const picture = address?.match(/^preview\/[a-z]+\/[0-9a-z-]+\.jpg$/) && join(config.root, config.build.outDir, address)
          if (picture && existsSync(picture)) return void createReadStream(picture).pipe(res.setHeader('content-type', 'image/jpeg'))
          next()
        } catch (e) { next(e) }
      })
    },
  }
}
