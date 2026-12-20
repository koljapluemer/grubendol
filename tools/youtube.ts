// Finds YouTube videos by what is said in them, and gets their subtitles, through the Filmot API. Everything it gets is kept in
// texts/youtube/, which git ignores, and is never asked for twice.
//   node tools/youtube.ts search '"oyster mushrooms" profit' [title='mushroom farm'] [any other parameter of getsubtitlesearch]
//   node tools/youtube.ts get <video id>...     writes texts/youtube/<video id>.txt, at 2 credits for every ten
//   node tools/youtube.ts credits
import { createHash } from 'node:crypto'
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

const API = 'https://apiv1.filmot.com/api/v1/'
const root = resolve(import.meta.dirname, '..'), dir = resolve(root, 'texts/youtube'), ledger = resolve(dir, 'credits.jsonl')
mkdirSync(resolve(dir, 'searches'), { recursive: true })
if (existsSync(resolve(root, '.env'))) process.loadEnvFile(resolve(root, '.env'))

/** All that may ever be spent, over all runs. */
const BUDGET = Number(process.env.FILMOT_BUDGET ?? 100)
const spent = () => (existsSync(ledger) ? readFileSync(ledger, 'utf8').trim().split('\n').filter(Boolean).reduce((sum, line) => sum + JSON.parse(line).cost, 0) : 0)

/** The key only goes into a header, so that no address or message can contain it. */
async function ask(path: string, params: Record<string, string>, expected: number) {
  const key = process.env.FILMOT_API_KEY
  if (!key) throw new Error('FILMOT_API_KEY is not set')
  if (spent() + expected > BUDGET) throw new Error(`would cost ${expected} credits, but ${spent()} of ${BUDGET} are spent`)
  const res = await fetch(`${API}${path}?${new URLSearchParams(params)}`, { headers: { 'X-API-Key': key }, signal: AbortSignal.timeout(120_000) })
  const body = await res.text()
  const cost = Number(res.headers.get('X-API-Credit-Cost') ?? (res.ok ? expected : 0))
  appendFileSync(ledger, JSON.stringify({ at: new Date().toISOString(), path, cost, left: res.headers.get('X-API-Credits-Remaining') }) + '\n')
  if (!res.ok) throw new Error(`${path} answered ${res.status}: ${body.slice(0, 300)}`)
  return JSON.parse(body)
}

type Video = { id: string; title: string; channelname: string; uploaddate: string; duration: string; viewcount: string; channelsubcount: string; description: string; subtitles?: string | Track[] }
type Track = { lang: string; isauto: number; transcript: { t: string; s: number }[] }

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
/** One text to read, with the time every half minute. Subtitles that somebody wrote are better than automatic ones. */
function readable(v: Video) {
  const tracks: Track[] = typeof v.subtitles === 'string' ? JSON.parse(v.subtitles || '[]') : v.subtitles ?? []
  const track = tracks.toSorted((a, b) => a.isauto - b.isauto).find((t) => t.transcript?.length)
  if (!track) return
  const parts = Map.groupBy(track.transcript, (l) => Math.floor(l.s / 30))
  const said = [...parts.values()].map((lines) => `[${clock(lines[0].s)}] ${lines.map((l) => l.t.replace(/\s+/g, ' ').trim()).join(' ')}`)
  return [v.title, `${v.channelname} (${v.channelsubcount} subscribers), ${v.uploaddate}, ${clock(Number(v.duration))} long, ${v.viewcount} views`,
    `https://www.youtube.com/watch?v=${v.id}`, `Subtitles: ${track.isauto ? 'automatic' : 'written by somebody'}`, '', v.description ?? '', '', ...said, ''].join('\n')
}

const [command, ...args] = process.argv.slice(2)
if (command === 'search') {
  const params: Record<string, string> = {
    query: args[0], lang: 'en', perPageCount: '100', sortField: 'bm25match', sortOrder: 'desc', format: 'json', exportInline: '1',
    columns: 'id,title,channelname,channelid,uploaddate,duration,viewcount,channelsubcount,hits',
    ...Object.fromEntries(args.slice(1).map((a) => [a.slice(0, a.indexOf('=')), a.slice(a.indexOf('=') + 1)])),
  }
  const file = resolve(dir, 'searches', `${createHash('sha1').update(JSON.stringify(params)).digest('hex').slice(0, 12)}.json`)
  const channels = params.channelID?.startsWith('-') ? 0 : params.channelID?.split(',').length ?? 0
  if (!existsSync(file)) writeFileSync(file, JSON.stringify({ params, found: await ask('getsubtitlesearch', params, channels > 0 && channels < 6 ? 1 : 5) }, null, 1))
  console.log(file)
} else if (command === 'get') {
  const wrong = args.filter((id) => !/^[\w-]{11}$/.test(id))
  if (wrong.length) throw new Error(`no video ids: ${wrong.join(', ')}`)
  const missing = [...new Set(args)].filter((id) => !existsSync(resolve(dir, `${id}.txt`)))
  for (let i = 0; i < missing.length; i += 10) {
    const ids = missing.slice(i, i + 10)
    const found: Video[] = await ask('getvideos', { id: ids.join(','), lang: 'en', columns: 'subtitles,description,viewcount,channelsubcount' }, 2)
    for (const video of found) {
      const text = readable(video)
      if (text) writeFileSync(resolve(dir, `${video.id}.txt`), text)
    }
    const without = ids.filter((id) => !existsSync(resolve(dir, `${id}.txt`)))
    if (without.length) console.log(`no subtitles, so try "Show transcript" in a browser: ${without.join(' ')}`)
  }
} else if (command !== 'credits') throw new Error('search, get or credits?')
console.log(`${spent()} of ${BUDGET} credits spent`)
