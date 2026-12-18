// What makes records invalid. Only the check and the tests need it, so it isn't part of the page.
import { isWithdrawn, KINDS, latestOf, membersOf, phraseKey, restsOn, type Entry, type Kind } from './model.ts'
import { identifier } from './source.ts'

const WITHDRAWABLE = ['withdrawn', 'sameAs']
const FIELDS: Record<Entry['type'], { required: string[]; optional?: string[] }> = {
  source: { required: ['title', 'ids'], optional: WITHDRAWABLE },
  question: { required: ['text'], optional: WITHDRAWABLE },
  assertion: { required: ['text'], optional: ['about', ...WITHDRAWABLE] },
  link: { required: ['from', 'to', 'label'], optional: WITHDRAWABLE },
  hyperedge: { required: ['kind', 'from'], optional: ['to', 'weight', 'where', 'quote', 'visual', ...WITHDRAWABLE] },
  evaluation: { required: ['target', 'targetVersion'], optional: ['agrees', 'weight'] },
  phrase: { required: ['use', 'text', 'color'], optional: ['about', 'from', 'to', ...WITHDRAWABLE] },
  contribution: { required: ['author', 'context'] },
}
const BASE = ['type', 'id', 'version', 'created']
const CARDS = ['question', 'assertion']
const TARGETS = [...CARDS, 'source', 'link', 'hyperedge']
/** What each kind of hyperedge leads from and to, and how many it takes at least. */
const SHAPES: Record<Kind, { from: string; least: number; most?: number; to?: string[] }> = {
  states: { from: 'source', least: 1, most: 1, to: ['assertion'] },
  answers: { from: 'assertion', least: 1, to: ['question'] },
  implies: { from: 'assertion', least: 1, to: ['assertion', 'source', 'hyperedge'] },
  contradicts: { from: 'assertion', least: 1, to: ['assertion', 'source', 'hyperedge'] },
  'at-most-one': { from: 'assertion', least: 2 },
  'at-least-one': { from: 'assertion', least: 2 },
}
const isWeight = (w: unknown) => typeof w === 'number' && w >= 0 && w <= 1
/** In lower case, because GitHub treats "Ada" and "ada" as the same account. */
const LOGIN = /^[a-z0-9][a-z0-9-]{0,38}$/
const UUID_V7 = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

/** What is left of a text if spacing and case don't matter. */
export const plain = (text: string) => text.normalize('NFKC').replace(/\s+/g, ' ').trim().toLowerCase()

/** Everything that is wrong with a complete set of records, in words. */
export function problemsIn(entries: Entry[]): string[] {
  const problems: string[] = []
  const versions = new Map<string, Entry[]>()
  for (const e of entries) versions.set(e.id, [...(versions.get(e.id) ?? []), e])
  const typeOf = (id: string) => versions.get(id)?.[0].type

  for (const [id, all] of versions) {
    if (!UUID_V7.test(id)) problems.push(`${id}: the id must be a UUIDv7`)
    if (all.some((e) => e.type !== all[0].type)) problems.push(`${id}: an edit can't change the type`)
    const numbers = all.map((e) => e.version).sort((a, b) => a - b)
    if (numbers.some((n, i) => n !== i + 1)) problems.push(`${id}: versions must count up from 1, but are ${numbers.join(', ')}`)
  }

  for (const e of entries) {
    const say = (problem: string) => problems.push(`${e.type} ${e.id}: ${problem}`)
    const fields = FIELDS[e.type]
    if (!fields) { say('unknown type'); continue }
    const has = e as unknown as Record<string, unknown>
    const required = [...BASE, ...(e.type === 'contribution' ? [] : ['contribution']), ...fields.required]
    for (const f of required) if (has[f] === undefined || has[f] === '') say(`needs "${f}"`)
    for (const f of Object.keys(e)) if (![...required, ...(fields.optional ?? [])].includes(f)) say(`unknown field "${f}"`)
    if (Number.isNaN(Date.parse(e.created))) say('"created" must be a date')
    if (e.type === 'contribution') {
      if (e.author && !LOGIN.test(e.author)) say('the author must be a GitHub login in lower case')
      if (versions.get(e.id)!.some((v) => v.type === 'contribution' && v.author !== e.author)) say('an edit can\'t change the author')
    } else if (e.contribution && typeOf(e.contribution) !== 'contribution') say('"contribution" must be the id of a contribution')

    if (has.withdrawn !== undefined && has.withdrawn !== true) say('"withdrawn" can only be true, or left out')
    if (has.withdrawn && e.version === 1) say('can\'t be withdrawn in its first version')
    if (has.sameAs !== undefined) {
      if (!has.withdrawn) say('only a withdrawn record can name the one it is the same as')
      if (has.sameAs === e.id) say('can\'t be the same as itself')
      else if (typeOf(has.sameAs as string) !== e.type) say(`can only be the same as another ${e.type}`)
    }
    if (e.type === 'question' && !e.text?.endsWith('?')) say('must end with a question mark')
    if (e.type === 'assertion') {
      if (!/^~ \S/.test(e.text ?? '')) say('must start with "~ "')
      if (e.about !== undefined && !TARGETS.includes(typeOf(e.about)!)) say(`can't be about ${typeOf(e.about) ?? 'something missing'}`)
    }
    if (e.type === 'source' && !(Array.isArray(e.ids) && e.ids.every((i) => typeof i === 'string' && i.trim()))) say('"ids" must be a list of identifiers, which may be empty')
    if (e.type === 'link') {
      if (!CARDS.includes(typeOf(e.from)!)) say(`can't start at ${typeOf(e.from) ?? 'something missing'}`)
      if (!CARDS.includes(typeOf(e.to)!)) say(`can't lead to ${typeOf(e.to) ?? 'something missing'}`)
      if (e.from === e.to) say('can\'t connect a record to itself')
    }
    if (e.type === 'hyperedge') {
      const shape = KINDS.includes(e.kind) ? SHAPES[e.kind] : undefined
      if (!shape || !Array.isArray(e.from)) { say(`the kind must be one of ${KINDS.join(', ')}, and "from" a list`); continue }
      if (e.from.length < shape.least || e.from.length > (shape.most ?? Infinity)) say(`"${e.kind}" needs ${shape.most ? 'exactly' : 'at least'} ${shape.least} in "from"`)
      for (const id of e.from) if (typeOf(id) !== shape.from) say(`"${e.kind}" can't start at ${typeOf(id) ?? 'something missing'}`)
      if (!shape.to) { if (e.to !== undefined) say(`"${e.kind}" has no "to"`) }
      else if (!shape.to.includes(typeOf(e.to!)!)) say(`"${e.kind}" can't lead to ${typeOf(e.to!) ?? 'something missing'}`)
      if (new Set(membersOf(e)).size < membersOf(e).length) say('can\'t hold the same record twice')
      if (e.kind === 'answers' ? e.weight !== undefined : !isWeight(e.weight)) say(e.kind === 'answers' ? 'has no weight' : 'needs a weight from 0 to 1')
      if (e.kind !== 'states' && (e.where ?? e.quote ?? e.visual) !== undefined) say('only "states" can have a place, a quote or a visual')
      if (e.visual !== undefined && !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(e.visual)) say('the visual must be a name in lower case with hyphens')
    }
    if (e.type === 'phrase') {
      const { hue, strength } = e.color ?? {}
      if (!(hue >= 0 && hue < 360 && strength >= 0 && strength <= 1)) say('the color needs a hue from 0 to 360 and a strength from 0 to 1')
      const types = (found: unknown, allowed: string[]) => Array.isArray(found) && found.length > 0 && found.every((t) => allowed.includes(t))
      const fits = e.use === 'assertion' ? types(e.about, TARGETS) && !has.from && !has.to
        : e.use === 'label' && types(e.from, CARDS) && types(e.to, CARDS) && !has.about
      if (!fits) say('must be an assertion "about" some types, or a label "from" some types "to" others')
    }
    if (e.type === 'evaluation') {
      const target = versions.get(e.target)?.[0]
      if (target?.type === 'hyperedge' ? target.kind === 'answers' || !isWeight(e.weight) || e.agrees !== undefined
        : target?.type === 'link' || (target?.type === 'assertion' && target.about !== undefined) ? typeof e.agrees !== 'boolean' || e.weight !== undefined : true)
        say('must give a hyperedge other than "answers" a weight, or say whether it agrees with a link or a judgement')
      else {
        const judged = versions.get(e.target)!.find((a) => a.version === e.targetVersion)
        if (!judged) say('evaluates a version that doesn\'t exist')
        else if (isWithdrawn(judged)) say('evaluates a version that withdraws its record')
      }
    }
  }

  const latest = latestOf(entries)

  // Whether a rule holds may depend on another rule, but in the end on something that isn't one. The same goes for judgements of judgements.
  const settled = new Set<string>()
  for (const start of latest.keys()) for (let path = [start]; path.length;) {
    const id = path.at(-1)!, e = latest.get(id)
    const next = e && restsOn(e).find((to) => !settled.has(to))
    if (!next) { settled.add(id); path.pop(); continue }
    if (path.includes(next)) { problems.push(`${latest.get(next)?.type} ${next}: rests on itself, through ${path.slice(path.indexOf(next) + 1).join(', ') || 'nothing else'}`); path.forEach((p) => settled.add(p)); break }
    path.push(next)
  }

  // The same judgement, link or card twice would split the evaluations and the links, and the same phrase twice could have two colours.
  // Adding from the same source again, or by a second run of the same search, makes such copies first, so they are caught here.
  // Copies in other words can't be caught by code: people withdraw them with "sameAs".
  const taken = new Map<string, string>()
  for (const e of latest.values()) {
    if (isWithdrawn(e)) {
      const same = (e as { sameAs?: string }).sameAs
      if (same && same !== e.id && isWithdrawn(latest.get(same))) problems.push(`${e.type} ${e.id}: is the same as ${same}, which is withdrawn too, so name the one that stays`)
      continue
    }
    const key = e.type === 'assertion' ? `${e.about ?? ''} ${plain(e.text)}`
      : e.type === 'phrase' ? phraseKey(e.use, e.text)
      : e.type === 'link' ? `${e.from} ${e.label} ${e.to}`
      : e.type === 'hyperedge' ? `${e.kind} ${e.from.toSorted().join(' ')} ${e.to ?? ''}${e.kind === 'states' ? ` ${e.where ?? ''} ${e.quote ?? ''}` : ''}`
      : e.type === 'question' ? `question ${plain(e.text)}`
      : undefined
    // Every identifier belongs to one source only. A source without any is found by its title.
    if (e.type === 'source') for (const id of new Set(e.ids.length ? e.ids.map(identifier) : [plain(e.title)])) {
      const first = taken.get(id)
      if (first) problems.push(`source ${e.id}: ${id} is already there as ${first}, so withdraw one with "sameAs" naming the other`)
      else taken.set(id, e.id)
    }
    if (!key) continue
    const first = taken.get(key)
    if (first) problems.push(`${e.type} ${e.id}: is already there as ${first}${e.type === 'phrase' ? '' : ', so withdraw one with "sameAs" naming the other'}`)
    else taken.set(key, e.id)
  }
  return problems
}
