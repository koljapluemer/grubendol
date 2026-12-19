// What makes records invalid. Only the check and the tests need it, so it isn't part of the page.
import { citedIn, FIND_ME, forwarding, idOf, isForward, KEY, KINDS, membersOf, partsOf, phraseKey, restsOn, settled, type Data, type Entry, type Kind } from './model.ts'
import { isIsbn10, isIsbn13, marksOf } from './source.ts'

const FIELDS: Record<Entry['type'], { required: string[]; optional?: string[] }> = {
  question: { required: ['id', 'text'] },
  assertion: { required: ['id', 'text'], optional: ['about'] },
  link: { required: ['id', 'from', 'to', 'label'] },
  hyperedge: { required: ['id', 'kind', 'from'], optional: ['to'] },
  source: { required: ['key', 'humanReadableRef', 'findMe', 'rels'] },
}
const CARDS = ['question', 'assertion']
const TARGETS = [...CARDS, 'link', 'hyperedge']
/** What each kind of hyperedge leads from and to, and how many it takes at least. */
const SHAPES: Record<Kind, { least: number; most?: number; to?: string[] }> = {
  answers: { least: 1, most: 1, to: ['question'] },
  implies: { least: 1, to: ['assertion', 'hyperedge'] },
  contradicts: { least: 1, to: ['assertion', 'hyperedge'] },
  'at-most-one': { least: 2 },
  'at-least-one': { least: 2 },
}
/** In lower case, because GitHub treats "Ada" and "ada" as the same account. */
const LOGIN = /^[a-z0-9][a-z0-9-]{0,38}$/
const UUID_V7 = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
const isText = (t: unknown): t is string => typeof t === 'string' && t.trim() !== ''
const isDict = (d: unknown): d is Record<string, unknown> => typeof d === 'object' && d !== null && !Array.isArray(d)

/** What is left of a text if spacing and case don't matter. */
const plain = (text: string) => text.normalize('NFKC').replace(/\s+/g, ' ').trim().toLowerCase()

/** Everything that is wrong with a complete set of records, in words. */
export function problemsIn({ records, ratings, phrases }: Omit<Data, 'history'>): string[] {
  const problems: string[] = []
  const byId = new Map(records.map((e) => [idOf(e), e]))
  const end = forwarding(records)
  /** Of the record that stays, if this one is the same as another. */
  const typeOf = (id: string) => byId.get(end(id))?.type
  const count = Map.groupBy(records, idOf)
  for (const [id, all] of count) if (all.length > 1) problems.push(`${id}: is there ${all.length} times`)

  for (const e of records) {
    const say = (problem: string) => problems.push(`${e.type} ${idOf(e)}: ${problem}`)
    const fields = FIELDS[e.type]
    if (!fields) { say('unknown type'); continue }
    const has = e as unknown as Record<string, unknown>
    const name = e.type === 'source' ? 'key' : 'id'
    const required = ['type', ...(isForward(e) ? [name, 'sameAs'] : fields.required)]
    const missing = required.filter((f) => has[f] === undefined || has[f] === '')
    for (const f of missing) say(`needs "${f}"`)
    for (const f of Object.keys(e)) if (![...required, ...(isForward(e) ? [] : fields.optional ?? [])].includes(f)) say(`unknown field "${f}"`)
    if (missing.length) continue
    if (e.type === 'source' ? !KEY.test(e.key!) : !UUID_V7.test(e.id!)) say(e.type === 'source' ? 'the key must be in lower case with hyphens' : 'the id must be a UUIDv7')
    if (isForward(e)) {
      const there = byId.get(end(e.sameAs))
      if (!there || isForward(there) || there.type !== e.type) say(`can only be the same as another ${e.type}`)
      continue
    }

    if (e.type === 'question' || e.type === 'assertion') {
      for (const key of citedIn(e)) if (typeOf(key) !== 'source') say(`there is no source [[${key}]]`)
      if (partsOf(e.text).some((part, i) => i % 2 === 0 && /\[\[|\]\]/.test(part))) say('has a [[ or ]] that belongs to no source')
    }
    if (e.type === 'question' && !e.text.endsWith('?')) say('must end with a question mark')
    if (e.type === 'assertion') {
      if (!/^~ \S/.test(e.text)) say('must start with "~ "')
      if (e.about !== undefined && !TARGETS.includes(typeOf(e.about)!)) say(`can't be about ${typeOf(e.about) ?? 'something missing'}`)
    }
    if (e.type === 'source') {
      if (!isDict(e.findMe) || !isDict(e.rels)) { say('"findMe" and "rels" must be objects, which may be empty'); continue }
      for (const [how, value] of Object.entries(e.findMe)) {
        if (!(FIND_ME as readonly string[]).includes(how)) say(`"findMe" can't hold "${how}", only ${FIND_ME.join(', ')}`)
        else if (!isText(value)) say(`"${how}" must be a text`)
        else if (how.endsWith('link') && !/^https?:\/\/\S+$/.test(value)) say(`"${how}" must be a web address`)
        else if (how === 'doi' && !/^10\.\d+\/\S+$/.test(value)) say('"doi" must start with "10.", without an address')
        else if ((how === 'isbn10' && !isIsbn10(value)) || (how === 'isbn13' && !isIsbn13(value))) say(`"${how}" must be a valid ISBN, without hyphens`)
      }
      for (const [key, label] of Object.entries(e.rels)) {
        if (typeOf(key) !== 'source' || end(key) === e.key) say(`"rels" can only name other sources, and not "${key}"`)
        if (!isText(label)) say(`"rels" must say how it is connected to "${key}"`)
      }
    }
    if (e.type === 'link') {
      if (!CARDS.includes(typeOf(e.from)!)) say(`can't start at ${typeOf(e.from) ?? 'something missing'}`)
      if (!CARDS.includes(typeOf(e.to)!)) say(`can't lead to ${typeOf(e.to) ?? 'something missing'}`)
      if (end(e.from) === end(e.to)) say('can\'t connect a record to itself')
    }
    if (e.type === 'hyperedge') {
      const shape = KINDS.includes(e.kind) ? SHAPES[e.kind] : undefined
      if (!shape || !Array.isArray(e.from)) { say(`the kind must be one of ${KINDS.join(', ')}, and "from" a list`); continue }
      if (e.from.length < shape.least || e.from.length > (shape.most ?? Infinity)) say(`"${e.kind}" needs ${shape.most ? 'exactly' : 'at least'} ${shape.least} in "from"`)
      for (const id of e.from) if (typeOf(id) !== 'assertion') say(`"${e.kind}" can't start at ${typeOf(id) ?? 'something missing'}`)
      if (!shape.to) { if (e.to !== undefined) say(`"${e.kind}" has no "to"`) }
      else if (!shape.to.includes(typeOf(e.to!)!)) say(`"${e.kind}" can't lead to ${typeOf(e.to!) ?? 'something missing'}`)
      if (new Set(membersOf(e).map(end)).size < membersOf(e).length) say('can\'t hold the same record twice')
    }
  }

  for (const { person, target, value } of ratings) {
    const say = (problem: string) => problems.push(`rating of ${target} by ${person}: ${problem}`)
    const rated = byId.get(end(target))
    if (!LOGIN.test(person)) say('the person must be a GitHub login in lower case')
    if (!(typeof value === 'number' && value >= 0 && value <= 1)) say('the value must be from 0 to 1')
    if (!rated || isForward(rated) || !(rated.type === 'link' || (rated.type === 'hyperedge' && rated.kind !== 'answers') || (rated.type === 'assertion' && rated.about)))
      say('only links, hyperedges other than "answers" and assertions about another record can be rated')
  }

  const known = new Set<string>()
  for (const p of phrases) {
    const say = (problem: string) => problems.push(`phrase "${p.text}": ${problem}`)
    const has = p as unknown as Record<string, unknown>, { hue, strength } = p.color ?? {}
    if (!isText(p.text)) say('needs a text')
    if (!(hue >= 0 && hue < 360 && strength >= 0 && strength <= 1)) say('the color needs a hue from 0 to 360 and a strength from 0 to 1')
    const types = (found: unknown, allowed: string[]) => Array.isArray(found) && found.length > 0 && found.every((t) => allowed.includes(t))
    const fits = p.use === 'assertion' ? types(p.about, TARGETS) && !has.from && !has.to
      : p.use === 'label' && types(p.from, CARDS) && types(p.to, CARDS) && !has.about
    if (!fits) say('must be an assertion "about" some types, or a label "from" some types "to" others')
    const key = phraseKey(p.use, p.text)
    if (known.has(key)) say('is already there')
    known.add(key)
  }
  // The rest compares records with each other, which only makes sense once each of them is sound.
  if (problems.length) return problems

  const entries = settled(records), there = new Map(entries.map((e) => [idOf(e), e]))
  // Whether a rule holds may depend on another rule, but in the end on something that isn't one. The same goes for assertions about assertions.
  const done = new Set<string>()
  for (const start of there.keys()) for (let path = [start]; path.length;) {
    const id = path.at(-1)!, next = restsOn(there.get(id)!).find((to) => !done.has(to))
    if (!next) { done.add(id); path.pop(); continue }
    if (path.includes(next)) { problems.push(`${there.get(next)!.type} ${next}: rests on itself, through ${path.slice(path.indexOf(next) + 1).join(', ') || 'nothing else'}`); path.forEach((p) => done.add(p)); break }
    path.push(next)
  }

  // The same record twice would split what is linked to it and how people rate it. Adding from the same source again makes such
  // copies first, so they are caught here. Copies in other words can't be caught by code: people forward them with "sameAs".
  const taken = new Map<string, string>()
  for (const e of entries) {
    const marks = e.type === 'source' ? [...marksOf(e), `ref ${plain(e.humanReadableRef)}`]
      : e.type === 'link' ? [`${e.from} ${e.label} ${e.to}`]
      : e.type === 'hyperedge' ? [`${e.kind} ${e.from.toSorted().join(' ')} ${e.to ?? ''}`]
      : [`${e.type} ${e.type === 'assertion' ? e.about ?? '' : ''} ${plain(e.text)}`]
    for (const mark of marks) {
      const first = taken.get(mark)
      if (first) problems.push(`${e.type} ${idOf(e)}: has the same ${mark.startsWith('ref ') ? 'humanReadableRef' : e.type === 'source' ? mark : 'content'} as ${first}. ${mark.startsWith('ref ') ? 'Readers couldn\'t tell them apart' : 'Keep one, and let the other only say "sameAs"'}`)
      else taken.set(mark, idOf(e))
    }
  }
  return problems
}
