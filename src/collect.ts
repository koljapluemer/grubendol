// Small helpers for maps and sets. Some are built into newer browsers, but Safari only has them since iOS 17, and the site should work from 16.4.

/** Adds a value to the list under a key. */
export const addTo = <K, V>(lists: Map<K, V[]>, key: K, value: V) => void (lists.get(key)?.push(value) ?? lists.set(key, [value]))

export function groupBy<K, V>(values: Iterable<V>, keyOf: (value: V) => K): Map<K, V[]> {
  const groups = new Map<K, V[]>()
  for (const value of values) addTo(groups, keyOf(value), value)
  return groups
}
export const union = <T>(a: Set<T>, b: Iterable<T>) => new Set([...a, ...b])
export const difference = <T>(a: Set<T>, b: Set<T>) => new Set([...a].filter((x) => !b.has(x)))
