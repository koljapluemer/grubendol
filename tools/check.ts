// Checks the records, and compares quotes with the sources' texts where they are in texts/.
import { existsSync, readFileSync } from 'node:fs'
import { parseEntries, phraseKey, problemsIn } from '../src/model.ts'

const entries = ['data/phrases.jsonl', 'data/seed.jsonl'].flatMap((f) => parseEntries(readFileSync(f, 'utf8')))
const problems = problemsIn(entries)

// texts/index.json says which file holds the text behind which link.
const texts: Record<string, string> = existsSync('texts/index.json') ? JSON.parse(readFileSync('texts/index.json', 'utf8')) : {}
const plain = (s: string) => s.normalize('NFKC').replace(/[­​]/g, '').replace(/[’‘]/g, "'").replace(/\s+/g, ' ').toLowerCase()
let compared = 0
const missing = new Set<string>()
for (const e of entries) {
  if (e.type !== 'evidence' || !e.quote) continue
  const file = texts[e.source.url ?? '']
  if (!file) { missing.add(e.source.url ?? e.source.title); continue }
  compared++
  if (!plain(readFileSync(`texts/${file}`, 'utf8')).includes(plain(e.quote))) problems.push(`evidence ${e.id}: quote not found in texts/${file}`)
}

const counts = Map.groupBy(entries, (e) => e.type)
console.log([...counts].map(([type, all]) => `${all.length} ${type}`).join(', '))
console.log(`${compared} quotes compared with their source${missing.size ? `. No text to compare for:\n  ${[...missing].join('\n  ')}` : ''}`)

// Own wordings are allowed, but one that comes up often may be worth adding to the phrases.
const known = new Set(entries.flatMap((e) => (e.type === 'phrase' ? [phraseKey(e.use, e.text)] : [])))
const own = entries.flatMap((e) => (e.type === 'assertion' ? [phraseKey('assertion', e.text)] : e.type === 'relationship' ? [phraseKey('label', e.label)] : [])).filter((k) => !known.has(k))
if (own.length) console.log(`Not among the phrases:\n  ${[...new Set(own)].join('\n  ')}`)
if (problems.length) console.error(`\n${problems.join('\n')}`)
process.exit(problems.length ? 1 : 0)
