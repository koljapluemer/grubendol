// What makes records invalid. Only the check and the tests need it, so it isn't part of the page.
import { isWithdrawn, latestOf, phraseKey, type Entry } from './model.ts'

const WITHDRAWABLE = ['withdrawn', 'sameAs']
const FIELDS: Record<Entry['type'], { required: string[]; optional?: string[] }> = {
  question: { required: ['text'], optional: WITHDRAWABLE },
  belief: { required: ['text'], optional: WITHDRAWABLE },
  evidence: { required: ['text', 'source'], optional: ['quote', 'visual', ...WITHDRAWABLE] },
  assertion: { required: ['text', 'target'], optional: WITHDRAWABLE },
  relationship: { required: ['from', 'to', 'label'], optional: WITHDRAWABLE },
  evaluation: { required: ['target', 'targetVersion', 'agrees'] },
  phrase: { required: ['use', 'text', 'color'], optional: ['about', 'from', 'to', ...WITHDRAWABLE] },
  contribution: { required: ['author', 'context'] },
}
const BASE = ['type', 'id', 'version', 'created']
const CARDS = ['question', 'belief', 'evidence']
const TARGETS = [...CARDS, 'relationship']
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
    if (e.type === 'belief' && !/^~ \S/.test(e.text ?? '')) say('must start with "~ "')
    if (e.type === 'evidence') {
      if (!e.source?.title) say('the source needs a title')
      if (e.source?.url !== undefined && !/^https?:\/\//.test(e.source.url)) say('the source\'s url must start with http:// or https://')
      if (e.visual !== undefined && !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(e.visual)) say('the visual must be a name in lower case with hyphens')
    }
    // A reason for an assertion or a link would only show once that is opened. README.md says what to write instead.
    if (e.type === 'assertion' && !TARGETS.includes(typeOf(e.target)!)) say(`can't be about ${typeOf(e.target) ?? 'something missing'}`)
    if (e.type === 'relationship') {
      const ends = (end: string) => ['relationship', 'assertion'].includes(typeOf(end)!)
        ? ' (write what it skips as a belief, or link the reason to the record it judges)' : ''
      if (!CARDS.includes(typeOf(e.from)!)) say(`can't start at ${typeOf(e.from) ?? 'something missing'}${ends(e.from)}`)
      if (!CARDS.includes(typeOf(e.to)!)) say(`can't lead to ${typeOf(e.to) ?? 'something missing'}${ends(e.to)}`)
      if (e.from === e.to) say('can\'t connect a record to itself')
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
      if (!['assertion', 'relationship'].includes(typeOf(e.target)!)) say('only assertions and relationships can be evaluated')
      else {
        const judged = versions.get(e.target)!.find((a) => a.version === e.targetVersion)
        if (!judged) say('evaluates a version that doesn\'t exist')
        else if (isWithdrawn(judged)) say('evaluates a version that withdraws its record')
      }
    }
  }

  const latest = latestOf(entries)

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
    const key = e.type === 'assertion' ? `${e.target} ${e.text}`
      : e.type === 'phrase' ? phraseKey(e.use, e.text)
      : e.type === 'relationship' ? `${e.from} ${e.label} ${e.to}`
      : e.type === 'question' || e.type === 'belief' ? `${e.type} ${plain(e.text)}`
      : e.type === 'evidence' ? `evidence ${e.source?.url ?? e.source?.title} ${plain(e.text)}`
      : undefined
    if (!key) continue
    const first = taken.get(key)
    if (first) problems.push(`${e.type} ${e.id}: is already there as ${first}${e.type === 'phrase' || e.type === 'assertion' ? '' : ', so withdraw one with "sameAs" naming the other'}`)
    else taken.set(key, e.id)
  }
  return problems
}
