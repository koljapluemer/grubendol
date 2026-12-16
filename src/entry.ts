// Where to start when no question is chosen yet: the broad questions, which others lead into.
// Only the direction of links between questions counts, never their wording, so this works for any topic.
// docs/roadmap/entry-points.md says why, and what else could make a good start.
import type { Question, Relationship } from './model.ts'

export type EntryPoint = {
  question: Question
  /** The questions that lead into it, directly or through others. */
  beneath: Question[]
  /** Those that lead into it directly. */
  under: Question[]
}

/**
 * The questions that others lead into and that lead into nothing broader, those with the most beneath them first.
 * Questions that lead into each other in a circle are equally broad, and only one of them is given.
 */
export function broadQuestions(questions: Question[], relationships: Relationship[]): EntryPoint[] {
  const byId = new Map(questions.map((q) => [q.id, q]))
  const into = new Map<string, Set<string>>()
  const outOf = new Map<string, Set<string>>()
  const add = (index: Map<string, Set<string>>, key: string, value: string) => void (index.get(key)?.add(value) ?? index.set(key, new Set([value])))
  for (const r of relationships) {
    if (r.from === r.to || !byId.has(r.from) || !byId.has(r.to)) continue
    add(into, r.to, r.from)
    add(outOf, r.from, r.to)
  }
  const reach = (index: Map<string, Set<string>>, start: string) => {
    const seen = new Set<string>()
    for (let todo = [start]; todo.length;) for (const next of index.get(todo.pop()!) ?? []) if (!seen.has(next)) { seen.add(next); todo.push(next) }
    return seen
  }

  const found: EntryPoint[] = []
  const circles = new Set<string>()
  // Oldest first, so that the oldest question of a circle stands for it.
  for (const question of [...questions].sort((a, b) => (a.id < b.id ? -1 : 1))) {
    const below = reach(into, question.id)
    if (!below.size || ![...reach(outOf, question.id)].every((q) => below.has(q))) continue
    // Every question in a circle has the same questions below it, itself included.
    const circle = [...below].sort().join(' ')
    if (circles.has(circle)) continue
    circles.add(circle)
    below.delete(question.id)
    found.push({ question, beneath: [...below].map((q) => byId.get(q)!), under: [...into.get(question.id)!].filter((q) => q !== question.id).map((q) => byId.get(q)!) })
  }
  // Ids are UUIDv7, so a tie goes to the older question, and the order never changes by itself.
  return found.sort((a, b) => b.beneath.length - a.beneath.length || b.under.length - a.under.length || (a.question.id < b.question.id ? -1 : 1))
}
