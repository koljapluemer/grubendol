// Checks the records, and compares quotes with the sources' texts where they are in texts/.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { Graph } from '../src/model.ts'

const files = Object.fromEntries(readdirSync('data').filter((f) => f.endsWith('.yaml')).map((f) => [f, readFileSync(`data/${f}`, 'utf8')]))
const graph = new Graph(files)
const problems = [...graph.problems]

// texts/index.json says which file holds the text behind which link.
const texts: Record<string, string> = existsSync('texts/index.json') ? JSON.parse(readFileSync('texts/index.json', 'utf8')) : {}
const plain = (s: string) => s.normalize('NFKC').replace(/[­​]/g, '').replace(/[’‘]/g, "'").replace(/\s+/g, ' ').toLowerCase()
let checked = 0
const unchecked = new Set<string>()
for (const n of graph.nodes.values()) {
  if (!n.quote) continue
  const file = texts[n.link!]
  if (!file) { unchecked.add(n.link!); continue }
  checked++
  if (!plain(readFileSync(`texts/${file}`, 'utf8')).includes(plain(n.quote))) problems.push(`${n.id}: quote not found in texts/${file}`)
}

const count = (type: string) => [...graph.nodes.values()].filter((n) => n.type === type).length
console.log(`${count('question')} questions, ${count('belief')} beliefs, ${count('evidence')} evidence, ${count('thing')} things, ${graph.assertions.size} assertions, ${graph.ratings.length} ratings`)
console.log(`${checked} quotes compared with their source${unchecked.size ? `. No text to compare for:\n  ${[...unchecked].join('\n  ')}` : ''}`)
for (const q of graph.nodes.values()) {
  const rivals = graph.rivals(q.id)
  if (q.type !== 'question' || !rivals.length) continue
  console.log(`\n${q.text}`)
  for (const b of rivals) {
    const s = graph.standing(b, q.id)
    console.log(`  ${s.against} against, ${s.for} for · ${graph.nodes.get(b)!.text}`)
  }
}
if (problems.length) console.error(`\n${problems.join('\n')}`)
process.exit(problems.length ? 1 : 0)
