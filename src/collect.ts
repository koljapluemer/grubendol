// Small helpers for grouping things in maps.

/** Adds a value to the list under a key. */
export const addTo = <K, V>(lists: Map<K, V[]>, key: K, value: V) => void (lists.get(key)?.push(value) ?? lists.set(key, [value]))
