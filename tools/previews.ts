// Takes a picture of every question and start page of the site in dist/, for shared links and the start page itself.
// Needs Google Chrome, or any Chromium that the variable CHROME leads to.
import { mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { chromium, type Browser } from 'playwright-core'
import { preview } from 'vite'
import { addressOf, PREVIEW, previewOf, type Place } from '../src/address.ts'
import { readData } from './data.ts'
import { siteOf } from './site.ts'

const AT_ONCE = 6
const root = resolve(import.meta.dirname, '..'), out = resolve(root, 'dist')
const { previews } = siteOf({ ...readData(resolve(root, 'data')), history: {} })

const started = Date.now()
const server = await preview({ root, logLevel: 'warn', preview: { port: 0, host: '127.0.0.1', open: false } })
const site = server.resolvedUrls!.local[0]
const base = new URL(site).pathname
let browser: Browser | undefined
try {
  browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' })
  const take = async (places: Place[]) => {
    if (!places.length) return
    const page = await browser!.newPage({ viewport: PREVIEW, locale: 'en', reducedMotion: 'reduce' })
    const errors: Error[] = []
    page.on('pageerror', (e) => errors.push(e))
    await page.goto(`${site}${addressOf(places[0])}?preview`)
    for (const place of places) {
      // Moves on within the page, as loading all records again each time would take much longer.
      await page.evaluate((to) => { history.pushState(null, '', to); dispatchEvent(new PopStateEvent('popstate')) }, base + addressOf(place))
      await page.locator(place.question ? `.react-flow:not(.measuring) [data-id="${place.question}"] .middle` : '.start').waitFor()
      if (!place.question) await page.waitForFunction(() => [...document.images].every((i) => i.complete || i.getBoundingClientRect().top > innerHeight))
      if (errors.length) throw errors[0]
      const path = resolve(out, previewOf(place))
      mkdirSync(dirname(path), { recursive: true })
      await page.screenshot({ path, type: 'jpeg', quality: 85, animations: 'disabled' })
    }
    await page.close()
  }
  // Start pages show the pictures of questions, so they come last.
  const questions = Map.groupBy(previews.filter((p) => p.question), (p) => p.lang)
  const shares = [...questions.values()].flatMap((all) => {
    const size = Math.ceil(all.length / Math.max(1, Math.floor(AT_ONCE / questions.size)))
    return Array.from({ length: Math.ceil(all.length / size) }, (_, i) => all.slice(i * size, (i + 1) * size))
  })
  await Promise.all(shares.map(take))
  await take(previews.filter((p) => !p.question))
  console.log(`${previews.length} previews in ${((Date.now() - started) / 1000).toFixed(0)} s`)
} finally {
  await browser?.close()
  await server.close()
}
