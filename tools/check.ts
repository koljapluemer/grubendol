// Checks what is in data/.
import { resolve } from 'node:path'
import { citedIn, idOf, settled } from '../src/model.ts'
import { MemoryStore } from '../src/store.ts'
import { problemsIn } from '../src/validate.ts'
import { readData } from './data.ts'

const { problems: inFiles, ...data } = readData(resolve(import.meta.dirname, '../data'))
const problems = [...inFiles, ...problemsIn(data)]
if (problems.length) { console.error(problems.join('\n')); process.exit(1) }

const entries = settled(data.records)
console.log([...Map.groupBy(entries, (e) => e.type)].map(([type, all]) => `${all.length} ${type}`).join(', ') + `, ${data.ratings.length} rating, ${data.phrases.length} phrase`
  + [...Map.groupBy(data.translations, (t) => t.lang)].map(([lang, all]) => `, ${all.length} translation into ${lang}`).join(''))

// Nothing below is wrong, but someone should look at it.
const list = (title: string, items: Iterable<string>) => { const all = [...new Set(items)]; if (all.length) console.log(`${title}:\n  ${all.join('\n  ')}`) }
// Own wordings are allowed, but one that comes up often may be worth adding to the phrases.
const known = new Set(data.phrases.map((p) => p.text))
list('Not among the phrases', entries.flatMap((e) => (e.type === 'link' ? [e.label] : [])).filter((k) => !known.has(k)))
const rated = new Set(data.ratings.map((r) => r.target))
list('Hyperedges that nobody has rated, so they can mean anything', entries.flatMap((e) => (e.type === 'hyperedge' && e.kind !== 'answers' && !rated.has(e.id) ? [e.id] : [])))
const cited = new Set(entries.flatMap((e) => [...citedIn(e), ...(e.type === 'source' ? Object.keys(e.rels) : [])]))
list('Sources that nothing names', entries.flatMap((e) => (e.type === 'source' && !cited.has(idOf(e)) ? [e.key] : [])))
// The start page only shows questions that others lead into. Those under none of them can only be found by search.
const { found: broad } = await new MemoryStore({ ...data, history: {} }).entryPoints(Infinity)
const under = new Set(broad.flatMap((e) => [e.question.id, ...e.beneath.map((q) => q.id)]))
console.log(`${broad.length} broad questions to start from. ${entries.filter((e) => e.type === 'question').length - under.size} questions lead into none of them, not even through others, and can only be found by search`)
