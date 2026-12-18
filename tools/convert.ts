// Turns the records on main, with beliefs, evidence and relationships, into sources, assertions, links and hyperedges.
// It was run once, and the records were edited by hand afterwards. Running it again would overwrite those edits, so it only
// writes with --write. It stays here to show how the records came about.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { identifier } from '../src/source.ts'

type Old = Record<string, any> & { id: string; type: string; version: number; created: string; contribution: string }
const old = (file: string): Old[] => execFileSync('git', ['show', `0d6cbb3:${file}`], { encoding: 'utf8', maxBuffer: 1e8 }).trim().split('\n').map((l) => JSON.parse(l))
const CREATED = '2026-12-18'
/** New ids have to be the same each time, so they are made from what they stand for. */
const newId = (key: string) => {
  const time = Date.parse(`${CREATED}T12:00:00Z`).toString(16).padStart(12, '0'), hash = createHash('sha256').update(key).digest('hex')
  return `${time.slice(0, 8)}-${time.slice(8)}-7${hash.slice(0, 3)}-a${hash.slice(3, 6)}-${hash.slice(6, 18)}`
}

const contribution = {
  type: 'contribution', id: newId('contribution'), version: 1, author: 'koljapluemer', created: CREATED,
  context: 'Turning the example records into sources, assertions and hyperedges, with weights set by rule from the wording of the old links rather than judged one by one, with Opus 5.5',
}
const base = (id: string) => ({ id, version: 1, contribution: contribution.id, created: CREATED })

/** Words that keep their capital letter at the start of a claim. */
const NAMES = /^(LK-99|Lee|Zhu|Danish|Aarhus|Bovaer|Yip|Van|Nicola|Bussmann|Gurevich|Ghods|Held|Gill|Rippon|Reese|Menne|Lynas|Ocko|Murziakova|I )/
const claim = (text: string) => `~ ${NAMES.test(text) ? text : text[0].toLowerCase() + text.slice(1)}`
const judgement = (text: string) => claim(text).replace('this belief is too', 'this assertion is too')

/** "Zhu et al. (2023), results, text on Fig. 2" is a source and a place in it. "SEGES survey, in Undark (2026)" is Undark. */
function split(title: string): { title: string; where?: string } {
  const through = title.replace(/^[^()]*, in (?=[A-Z])/, '')
  const [, name, where] = through.match(/^(.*?\([^)]*\d{4}[a-z]?\))(?:, (?![A-Z])(.+))?$/) ?? through.match(/^(Coles.*preprint|Bretschneider.*Hamburg), (.+)$/) ?? [, through]
  return { title: name!, ...(where && { where }) }
}

/** What the old labels say in the new kinds, with a first guess at how likely each is to hold. */
const RULES: Record<string, [kind: string, weight: number]> = {
  'argues for': ['implies', 0.6], requires: ['implies', 0.95], 'is expected if': ['implies', 0.25],
  'argues against': ['contradicts', 0.6], 'rules out': ['contradicts', 0.95], 'is surprising if': ['contradicts', 0.35],
  'casts doubt on': ['contradicts', 0.4], 'may bias the sample behind': ['contradicts', 0.4], 'is a conflict of interest behind': ['contradicts', 0.2],
}
/** A source that says something is usually right about it, if it is sound at all. */
const STATED = 0.9

const seed = old('data/seed.jsonl')
const latest = new Map<string, Old>()
for (const e of seed) if (e.version > (latest.get(e.id)?.version ?? 0)) latest.set(e.id, e)
const out: object[] = [], notes: string[] = []
const sources = new Map<string, Old>()
const stated = new Map<string, string>()
const answers = new Map<string, Old>()
/** Links that were merged into another hyperedge, so that what judged them can follow. */
const merged = new Map<string, string>()

for (const e of latest.values()) if (e.type === 'evidence') {
  const { title, where } = split(e.source.title), key = e.source.url ? identifier(e.source.url) : title
  let source = sources.get(key)
  if (!source) sources.set(key, source = { type: 'source', ...base(newId(`source ${key}`)), title, ids: e.source.url ? [e.source.url] : [] })
  else if (source.title !== title) notes.push(`${key}: "${title}" became "${source.title}"`)
  const id = newId(`states ${e.id}`)
  stated.set(e.id, id)
  out.push({ type: 'hyperedge', ...base(id), kind: 'states', from: [source.id], to: e.id, weight: STATED, ...(where && { where }), ...(e.quote && { quote: e.quote }), ...(e.visual && { visual: e.visual }) })
}
for (const e of latest.values()) if (e.type === 'relationship') {
  const rule = RULES[e.label]
  if (e.label === 'answers') {
    const first = answers.get(e.to)
    if (first) { first.from.push(e.from); merged.set(e.id, first.id); continue }
    const edge = { type: 'hyperedge', ...base(e.id), kind: 'answers', from: [e.from], to: e.to }
    answers.set(e.to, edge)
    out.push(edge)
  } else if (rule && latest.get(e.from)!.type !== 'question' && latest.get(e.to)!.type !== 'question') {
    const doubts = ['casts doubt on', 'may bias the sample behind', 'is a conflict of interest behind'].includes(e.label)
    out.push({ type: 'hyperedge', ...base(e.id), kind: rule[0], from: [e.from], to: doubts ? stated.get(e.to) ?? e.to : e.to, weight: rule[1] })
  } else out.push({ type: 'link', ...base(e.id), from: e.from, to: e.to, label: e.label })
}
for (const { type, text, source: _s, quote: _q, visual: _v, target, ...e } of seed) {
  if (type === 'question') out.push({ type, ...e, text })
  if (type === 'belief') out.push({ type: 'assertion', ...e, text })
  if (type === 'evidence') out.push({ type: 'assertion', ...e, text: claim(text) })
  if (type === 'assertion') out.push({ type: 'assertion', ...e, text: judgement(text), about: merged.get(target) ?? target })
  if (!['question', 'belief', 'evidence', 'assertion', 'relationship'].includes(type)) throw new Error(`nothing is done with a ${type}`)
}

const CARD: Record<string, string[]> = { question: ['question'], belief: ['assertion'], evidence: ['assertion'], relationship: ['link', 'hyperedge'] }
const types = (all: string[]) => [...new Set(all.flatMap((t) => CARD[t]))]
const dropped: string[] = []
const phrases = old('data/phrases.jsonl').flatMap((p) => {
  if (p.use === 'label' && (RULES[p.text] || p.text === 'answers')) { dropped.push(p.text); return [] }
  return [p.use === 'label' ? { ...p, from: types(p.from), to: types(p.to) } : { ...p, text: judgement(p.text), about: types(p.about) }]
})

// Every old record is carried over, merged or dropped.
const ids = new Set([...out, ...phrases].map((e) => (e as Old).id))
const lost = [...latest.keys()].filter((id) => !ids.has(id) && !merged.has(id))
console.log(`${latest.size} old records: ${latest.size - merged.size - lost.length} kept their id, ${merged.size} answers merged into another hyperedge, ${lost.length} lost${lost.length ? `: ${lost}` : ''}`)
console.log(`${sources.size} sources. ${seed.filter((e) => e.type === 'relationship').length - [...latest.values()].filter((e) => e.type === 'relationship').length} earlier versions of links left out. Labels that are now kinds: ${dropped.join(', ')}`)
if (notes.length) console.log(`Sources under several titles:\n  ${notes.join('\n  ')}`)
if (process.argv.includes('--list')) for (const e of out as Old[]) if (e.type === 'source' || e.type === 'assertion' && !e.about || e.kind === 'states') console.log(e.type, e.title ?? e.text ?? e.where ?? '-')
for (const s of sources.values()) if (process.argv.includes('--list')) console.log('source', s.title, s.ids[0])

const ORDER = ['source', 'question', 'assertion', 'link', 'hyperedge']
const all = [...sources.values(), ...out as Old[]].sort((a, b) => ORDER.indexOf(a.type) - ORDER.indexOf(b.type))
const lines = (es: object[]) => es.map((e) => `${JSON.stringify(e)}\n`).join('')
if (process.argv.includes('--write')) {
  writeFileSync('data/seed.jsonl', lines(all))
  writeFileSync('data/phrases.jsonl', lines(phrases))
  const before = readFileSync('data/contributions.jsonl', 'utf8')
  if (!before.includes(contribution.id)) writeFileSync('data/contributions.jsonl', before + lines([contribution]))
}
