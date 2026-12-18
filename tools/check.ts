// Checks the records, and compares quotes with the sources' texts where they are in texts/.
import { existsSync, readFileSync } from 'node:fs'
import { hiddenWith, latestOf, parseEntries, phraseKey, type Hyperedge, type Source } from '../src/model.ts'
import { identifier } from '../src/source.ts'
import { MemoryStore } from '../src/store.ts'
import { plain, problemsIn } from '../src/validate.ts'

const entries = ['data/contributions.jsonl', 'data/phrases.jsonl', 'data/seed.jsonl'].flatMap((f) => parseEntries(readFileSync(f, 'utf8')))
const problems = problemsIn(entries)

// texts/index.json says which file holds the text behind which link.
const texts: Record<string, string> = existsSync('texts/index.json') ? JSON.parse(readFileSync('texts/index.json', 'utf8')) : {}
// PDFs and MathML write the degree sign in several ways, with spaces around it.
const wording = (s: string) => plain(s.normalize('NFKC').replace(/[­​]/g, '').replace(/[’‘]/g, "'").replace(/\s*[°∘◦˚]\s*/g, '°'))
const latest = latestOf(entries)
const sourceOf = (h: Hyperedge) => latest.get(h.from[0]) as Source
const states = entries.flatMap((e) => (e.type === 'hyperedge' && e.kind === 'states' ? [e] : []))
for (const e of states) {
  if (e.visual && !existsSync(`src/visuals/${e.visual}.tsx`)) problems.push(`hyperedge ${e.id}: there is no src/visuals/${e.visual}.tsx`)
}
const fileOf = new Map(Object.entries(texts).map(([address, file]) => [identifier(address), file]))
let compared = 0
const missing = new Set<string>()
for (const e of states) {
  if (!e.quote) continue
  const source = sourceOf(e), file = source.ids.map((id) => fileOf.get(identifier(id))).find(Boolean)
  if (!file) { missing.add(source.ids[0] ?? source.title); continue }
  compared++
  if (!wording(readFileSync(`texts/${file}`, 'utf8')).includes(wording(e.quote))) problems.push(`hyperedge ${e.id}: quote not found in texts/${file}`)
}

const counts = Map.groupBy(entries, (e) => e.type)
console.log([...counts].map(([type, all]) => `${all.length} ${type}`).join(', '))
console.log(`${compared} quotes compared with their source${missing.size ? `. No text to compare for:\n  ${[...missing].join('\n  ')}` : ''}`)

// Own wordings are allowed, but one that comes up often may be worth adding to the phrases.
const known = new Set(entries.flatMap((e) => (e.type === 'phrase' ? [phraseKey(e.use, e.text)] : [])))
const own = entries.flatMap((e) => (e.type === 'assertion' && e.about ? [phraseKey('assertion', e.text)] : e.type === 'link' ? [phraseKey('label', e.label)] : [])).filter((k) => !known.has(k))
if (own.length) console.log(`Not among the phrases:\n  ${[...new Set(own)].join('\n  ')}`)
// Two assertions that rest on the same words of the same source may say the same in other words, often after a second
// run over that source. That isn't wrong, since one sentence can show two things, but someone should look.
const quoted = Map.groupBy(states.filter((e) => e.quote && e === latest.get(e.id) && !e.withdrawn), (e) => `${e.from[0]} ${wording(e.quote!)}`)
const twice = [...quoted.values()].filter((all) => all.length > 1)
if (twice.length) console.log(`Rest on the same words of the same source. Withdraw one with "sameAs" if they say the same:\n  ${twice.map((all) => all.map((e) => e.to).join(' and ')).join('\n  ')}`)
// Withdrawing a record hides what hangs on it, which may be somebody else's work. That isn't wrong, but it should be dealt with.
const hidden = [...hiddenWith(latest)].map(([id, cause]) => {
  const same = (latest.get(cause) as { sameAs?: string }).sameAs
  return `${latest.get(id)!.type} ${id}, with ${cause}${same ? `, which is the same as ${same}` : ''}`
})
if (hidden.length) console.log(`Hidden with a withdrawn record. Point them at the record it is the same as, or withdraw them too:\n  ${hidden.join('\n  ')}`)
// The start page only shows questions that others lead into. Those under none of them can only be found by search.
const store = new MemoryStore(entries)
const broad = await store.entryPoints(Infinity)
const questions = entries.filter((e) => e.type === 'question')
const under = new Set(broad.flatMap((e) => [e.question.id, ...e.beneath.map((q) => q.id)]))
console.log(`${broad.length} broad questions to start from. ${new Set(questions.map((q) => q.id)).size - under.size} questions lead into none of them, not even through others, and can only be found by search`)
if (problems.length) console.error(`\n${problems.join('\n')}`)
process.exit(problems.length ? 1 : 0)
