// Reads data/, where every record is a file of its own, and what git knows about each of them.
import { execFileSync } from 'node:child_process'
import { readdirSync, readFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { idOf, type Change, type Data, type Entry, type Phrase, type Rating, type Stored, type Translation } from '../src/model.ts'

const FOLDERS: Record<Entry['type'], string> = { question: 'questions', assertion: 'assertions', link: 'links', hyperedge: 'hyperedges', source: 'sources' }

/** Where a record belongs, below data/. Ids start with the time they were made, so their end spreads them over the folders. */
export function pathOf(e: Stored | Translation) {
  if (e.type === 'translation') return `translations/${e.lang}/${e.id.slice(-4, -2)}/${e.id.slice(-2)}/${e.id}.json`
  const id = idOf(e)
  return e.type === 'source' ? `sources/${id.slice(0, 2)}/${id}.json` : `${FOLDERS[e.type]}/${id.slice(-4, -2)}/${id.slice(-2)}/${id}.json`
}
/** One way to write a record, so that a change shows only what changed. */
export const written = (e: Stored | Translation) => `${JSON.stringify(e, null, 2)}\n`

const filesIn = (dir: string) => readdirSync(dir, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => join(f.parentPath, f.name).slice(dir.length + 1)).sort()
const linesOf = (text: string) => text.split('\n').filter((l) => l.trim())

/** Everything in a folder laid out like data/, and what is wrong with the files themselves. What is wrong with the records is for validate.ts. */
export function readData(dir: string): Omit<Data, 'history'> & { problems: string[] } {
  const records: Stored[] = [], ratings: Rating[] = [], phrases: Phrase[] = [], translations: Translation[] = [], problems: string[] = []
  for (const file of filesIn(dir)) {
    const text = readFileSync(join(dir, file), 'utf8')
    try {
      const month = file.match(/^ratings\/([^/]+)\/\d{4}-\d{2}\.jsonl$/)
      if (file === 'phrases.jsonl') phrases.push(...linesOf(text).map((l) => JSON.parse(l) as Phrase))
      // Months sort by name, and later lines come later, so these are in order for each person.
      else if (month) ratings.push(...linesOf(text).map((l) => ({ person: month[1], ...(JSON.parse(l) as Omit<Rating, 'person'>) })))
      else {
        const e = JSON.parse(text) as Stored | Translation
        if (e.type === 'translation' ? typeof e.id !== 'string' || typeof e.lang !== 'string' : !FOLDERS[e.type] || typeof idOf(e) !== 'string') problems.push(`${file}: is no record`)
        else {
          if (file !== pathOf(e)) problems.push(`${file}: belongs at ${pathOf(e)}`)
          if (text !== written(e)) problems.push(`${file}: must be written as JSON with two spaces and a line break at the end`)
          if (e.type === 'translation') translations.push(e)
          else records.push(e)
        }
      }
    } catch (e) { problems.push(`${file}: ${(e as Error).message}`) }
  }
  return { records, ratings, phrases, translations, problems }
}

/** The commits that changed each record, oldest first. Those that only translated it don't count. Asked for all at once, because git takes about as long for one. */
export function historyOf(dir: string): Record<string, Change[]> {
  const log = execFileSync('git', ['log', '--reverse', '--no-renames', '--diff-filter=AM', '--name-only', '--format=%x00%h%x1f%an%x1f%as%x1f%s', '--', '.', ':!translations'], { cwd: dir, encoding: 'utf8', maxBuffer: 2 ** 30 })
  const history: Record<string, Change[]> = {}
  for (const part of log.split('\0').slice(1)) {
    const [head, ...files] = linesOf(part), [commit, by, date, message] = head.split('\x1f')
    for (const file of files) if (file.endsWith('.json')) (history[basename(file, '.json')] ??= []).push({ commit, by, date, message })
  }
  return history
}
