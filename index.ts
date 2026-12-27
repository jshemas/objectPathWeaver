import { getKeyValue as readKeyValue } from './lib/select.js'
import { parse as parsePath, split as splitPath } from './lib/path.js'
import { setKeyValue as writeKeyValue } from './lib/update.js'
import type { Mapping, MapperOptions } from './lib/types.js'

/**
 * Maps values selected from a source object into destination paths.
 *
 * @param source The object from which values are selected.
 * @param mapping A record mapping source paths to destination specifications.
 * @returns The newly created destination object or array.
 */
function ObjectMapper(
  source: unknown,
  mapping: Mapping,
  options?: MapperOptions | boolean
): Record<string, unknown> | unknown[] | null | undefined | Promise<unknown>
/**
 * Maps values selected from a source object into an existing destination.
 *
 * @param source The object from which values are selected.
 * @param destination The object or array to update.
 * @param mapping A record mapping source paths to destination specifications.
 * @returns The updated destination.
 */
function ObjectMapper<TDestination>(
  source: unknown,
  destination: TDestination,
  mapping: Mapping,
  options?: MapperOptions | boolean
): TDestination | Promise<TDestination>
/**
 * Applies each source-to-destination mapping rule in order.
 *
 * @param source The object from which values are selected.
 * @param destinationOrMapping An existing destination or the mapping record.
 * @param mapping The mapping record when an existing destination is supplied.
 * @returns The resulting destination.
 */
function ObjectMapper(
  source: unknown,
  destinationOrMapping: unknown,
  mapping?: Mapping | MapperOptions | boolean,
  options?: MapperOptions | boolean
): unknown {
  const thirdArgIsOptions = typeof mapping === 'boolean'
    || isMapperOptions(mapping)
  const hasDestination = mapping !== undefined && !thirdArgIsOptions
  const destination = hasDestination ? destinationOrMapping : undefined
  const rules = (hasDestination ? mapping : destinationOrMapping) as Mapping
  const suppliedOptions = hasDestination ? options : mapping
  const resolvedOptions = typeof suppliedOptions === 'boolean'
    ? hasDestination ? { mutation: suppliedOptions } : { passthrough: suppliedOptions }
    : suppliedOptions ?? {}
  const passthrough = resolvedOptions.passthrough === true
  const mutation = resolvedOptions.mutation !== false
  const matchingEmptyMapping = Object.keys(rules).length === 0

  let result: unknown
  if (!hasDestination) {
    result = passthrough ? cloneValue(source) : undefined
  } else if (passthrough) {
    if (mutation) {
      if (matchingEmptyMapping) {
        copyMatchingKeys(destination, source)
      }
      mergeMissing(destination, source)
      result = destination
    } else {
      const copy = cloneValue(destination)
      if (matchingEmptyMapping) {
        copyMatchingKeys(copy, source)
      }
      result = mergeMissing(copy, source)
    }
  } else if (mutation) {
    result = destination
    if (matchingEmptyMapping) {
      copyMatchingKeys(result, source)
    }
  } else {
    result = cloneValue(destination)
    if (matchingEmptyMapping) {
      copyMatchingKeys(result, source)
    }
  }

  for (const sourceKey of Object.keys(rules)) {
    const destinationKey = rules[sourceKey]
    const data = readKeyValue(source, sourceKey)
    result = writeKeyValue(result, destinationKey, data, {
      src: source,
      srcItem: source,
      srckey: sourceKey,
      destkey: destinationKey,
    })
    if (isPromiseLike(result)) {
      const remainingKeys = Object.keys(rules).slice(Object.keys(rules).indexOf(sourceKey) + 1)
      return result.then((resolved) =>
        applyRemainingRules(resolved, source, remainingKeys, rules),
      )
    }
  }

  return result
}

/** Applies remaining mapping rules after an asynchronous transform resolves. */
function applyRemainingRules(
  result: unknown,
  source: unknown,
  sourceKeys: string[],
  rules: Mapping,
): unknown {
  for (const sourceKey of sourceKeys) {
    const destinationKey = rules[sourceKey]
    const data = readKeyValue(source, sourceKey)
    result = writeKeyValue(result, destinationKey, data, {
      src: source,
      srcItem: source,
      srckey: sourceKey,
      destkey: destinationKey,
    })
    if (isPromiseLike(result)) {
      const nextIndex = sourceKeys.indexOf(sourceKey) + 1
      const remainingKeys = sourceKeys.slice(nextIndex)
      return result.then((resolved) =>
        applyRemainingRules(resolved, source, remainingKeys, rules),
      )
    }
  }
  return result
}

function isPromiseLike(value: unknown): value is Promise<unknown> {
  return typeof value === 'object'
    && value !== null
    && typeof (value as { then?: unknown }).then === 'function'
}

/** Checks whether a third argument is a mapper-options object, not a mapping record. */
function isMapperOptions(value: unknown): value is MapperOptions {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return false
  }

  const keys = Object.keys(value)
  return keys.length > 0
    && keys.every((key) => key === 'passthrough' || key === 'mutation')
    && keys.every((key) => typeof Reflect.get(value, key) === 'boolean')
}

/** Deeply copies arrays and plain objects while preserving cycles. */
function cloneValue(value: unknown, seen = new WeakMap<object, unknown>()): unknown {
  if (value === null || typeof value !== 'object') {
    return value
  }
  if (seen.has(value)) {
    return seen.get(value)
  }
  if (Array.isArray(value)) {
    const clone: unknown[] = []
    seen.set(value, clone)
    for (const item of value) {
      clone.push(cloneValue(item, seen))
    }
    return clone
  }

  const clone: Record<PropertyKey, unknown> = {}
  seen.set(value, clone)
  for (const key of Reflect.ownKeys(value)) {
    if (typeof key === 'string' && isUnsafePropertyName(key)) {
      continue
    }
    const descriptor = Object.getOwnPropertyDescriptor(value, key)
    if (descriptor?.enumerable) {
      Reflect.set(clone, key, cloneValue(Reflect.get(value, key), seen))
    }
  }
  return clone
}

/** Adds missing source properties to a destination without replacing existing values. */
function mergeMissing(destination: unknown, source: unknown): unknown {
  if (source === null || typeof source !== 'object') {
    return destination
  }
  if (destination === null || typeof destination !== 'object') {
    return cloneValue(source)
  }

  if (Array.isArray(source) && Array.isArray(destination)) {
    for (let index = 0; index < source.length; index += 1) {
      if (!(index in destination)) {
        destination[index] = cloneValue(source[index])
      } else if (isMergeableObject(destination[index]) && isMergeableObject(source[index])) {
        mergeMissing(destination[index], source[index])
      }
    }
    return destination
  }

  if (Array.isArray(destination) || Array.isArray(source)) {
    return destination
  }

  const target = destination as Record<PropertyKey, unknown>
  const sourceRecord = source as Record<PropertyKey, unknown>
  for (const key of Reflect.ownKeys(sourceRecord)) {
    if (typeof key === 'string' && isUnsafePropertyName(key)) {
      continue
    }
    const descriptor = Object.getOwnPropertyDescriptor(sourceRecord, key)
    if (!descriptor?.enumerable) {
      continue
    }
    const sourceValue = Reflect.get(sourceRecord, key)
    if (!Object.prototype.hasOwnProperty.call(target, key)) {
      Reflect.set(target, key, cloneValue(sourceValue))
    } else if (isMergeableObject(target[key]) && isMergeableObject(sourceValue)) {
      mergeMissing(target[key], sourceValue)
    }
  }
  return destination
}

/** Copies values from source keys that already exist in a destination template. */
function copyMatchingKeys(destination: unknown, source: unknown): unknown {
  if (!isMergeableObject(destination) || !isMergeableObject(source)
    || Array.isArray(destination) || Array.isArray(source)) {
    return destination
  }

  const target = destination as Record<PropertyKey, unknown>
  const sourceRecord = source as Record<PropertyKey, unknown>
  for (const key of Reflect.ownKeys(sourceRecord)) {
    if (typeof key === 'string' && isUnsafePropertyName(key)) {
      continue
    }
    const descriptor = Object.getOwnPropertyDescriptor(sourceRecord, key)
    if (!descriptor?.enumerable || !Object.prototype.hasOwnProperty.call(target, key)) {
      continue
    }

    const sourceValue = Reflect.get(sourceRecord, key)
    if (isMergeableObject(target[key]) && isMergeableObject(sourceValue)
      && !Array.isArray(target[key]) && !Array.isArray(sourceValue)) {
      copyMatchingKeys(target[key], sourceValue)
    } else {
      Reflect.set(target, key, cloneValue(sourceValue))
    }
  }
  return destination
}

function isMergeableObject(value: unknown): value is object {
  return value !== null && typeof value === 'object'
}

function isUnsafePropertyName(name: string): boolean {
  return name === '__proto__' || name === 'prototype' || name === 'constructor'
}

/** Exposes the mapper and its path and value helpers as a callable CommonJS API. */
const ObjectMapperWithHelpers = Object.assign(ObjectMapper, {
  /** Alias for the ObjectMapper function. */
  merge: ObjectMapper,
  /** Selects a value from a source using a dotted or indexed path. */
  getKeyValue: readKeyValue,
  /** Writes a value to a destination using a destination specification. */
  setKeyValue: writeKeyValue,
  /** Converts a path string into property and array-index tokens. */
  parse: parsePath,
  /** Splits a string on a delimiter while honoring escaped delimiters. */
  split: splitPath,
})

/** Exports the callable mapper with its helper methods. */
export = ObjectMapperWithHelpers
