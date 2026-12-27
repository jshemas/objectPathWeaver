import { parse } from './path.js'
import type { ParsedKey } from './types.js'

/**
 * Reads a value at a path from a source object.
 *
 * @param source The object to read from.
 * @param key The path to select.
 * @returns The selected value, or null when the path cannot be resolved.
 */
export function getKeyValue(source: unknown, key: string): unknown {
  const keys = parse(key)
  return keys ? select(source, keys) : null
}

/** Traverses parsed path tokens and returns the selected value. */
function select(source: unknown, keys: ParsedKey[]): unknown {
  if (keys.length === 0) {
    return source
  }

  const [key, ...remaining] = keys
  if (key.ix !== undefined) {
    return selectArray(source, key, remaining)
  }

  if (key.name !== undefined) {
    return selectObject(source, key.name, remaining)
  }

  return null
}

/** Selects an array index or applies the remaining path to every array item. */
function selectArray(source: unknown, key: ParsedKey, remaining: ParsedKey[]): unknown {
  if (!Array.isArray(source)) {
    if (remaining.length === 0) {
      return null
    }

    const selected = select(source, remaining)
    return selected === null || selected === undefined ? null : [selected]
  }

  const sourceValues = source as unknown[]
  const values = sourceValues.map((item) => {
    if (remaining.length === 0) {
      return item
    }

    const selected = select(item, remaining)
    if (selected === null && !hasResolvedNull(item, remaining)) {
      return undefined
    }
    return selected
  })
  const populated = values.filter((value) => value !== undefined)

  if (key.ix === '') {
    return populated.length > 0 ? populated : null
  }

  const index = Number.parseInt(key.ix ?? '', 10)
  if (!Number.isInteger(index)) {
    return null
  }

  const normalizedIndex = index < 0 ? values.length + index : index
  const value = values[normalizedIndex]
  return value ?? null
}

/** Selects an object property, wildcard values, or the first array item's property. */
function selectObject(source: unknown, name: string, remaining: ParsedKey[]): unknown {
  if (source === null || source === undefined || typeof source !== 'object') {
    return null
  }

  if (name === '*') {
    const entries: unknown[] = Array.isArray(source)
      ? source as unknown[]
      : Object.values(source as Record<string, unknown>)
    const selected = entries.map((entry) => {
      if (remaining.length === 0) {
        return entry
      }
      return select(entry, remaining)
    })
    const populated = selected.filter((value) => value !== null && value !== undefined)
    return populated.length > 0 ? populated : null
  }

  if (Array.isArray(source)) {
    const first = (source as unknown[])[0]
    if (first === null || first === undefined || typeof first !== 'object' || !hasOwn(first, name)) {
      return null
    }

    const value = recordValue(first, name)
    return remaining.length > 0 ? select(value, remaining) : value
  }

  const record = source as Record<string, unknown>
  if (!hasOwn(record, name)) {
    return null
  }

  const value = record[name]
  return remaining.length > 0 ? select(value, remaining) : value
}

/** Checks whether an object has the given own property. */
function hasOwn(value: object, key: PropertyKey): boolean {
  return Object.prototype.hasOwnProperty.call(value, key)
}

/** Reads an object property when the supplied value is an object. */
function recordValue(value: unknown, key: string): unknown {
  return value !== null && typeof value === 'object' ? Reflect.get(value, key) : undefined
}

/** Checks whether a path resolves to an explicit null value rather than a missing path. */
function hasResolvedNull(source: unknown, keys: ParsedKey[]): boolean {
  if (keys.length === 0) {
    return source === null
  }

  const [key, ...remaining] = keys
  if (key.ix !== undefined) {
    if (!Array.isArray(source) || key.ix !== '') {
      return false
    }
    return (source as unknown[]).some((item) => hasResolvedNull(item, remaining))
  }

  if (key.name === undefined || source === null || typeof source !== 'object') {
    return false
  }

  if (Array.isArray(source)) {
    const first = (source as unknown[])[0]
    return hasResolvedNull(first, keys)
  }

  const record = source as Record<string, unknown>
  if (!hasOwn(record, key.name)) {
    return false
  }

  const value = record[key.name]
  return remaining.length === 0 ? value === null : hasResolvedNull(value, remaining)
}
