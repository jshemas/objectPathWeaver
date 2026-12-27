import { getKeyValue as readKeyValue } from './lib/select.js'
import { parse as parsePath, split as splitPath } from './lib/path.js'
import { setKeyValue as writeKeyValue } from './lib/update.js'
import type { Mapping } from './lib/types.js'

/**
 * Maps values selected from a source object into destination paths.
 *
 * @param source The object from which values are selected.
 * @param mapping A record mapping source paths to destination specifications.
 * @returns The newly created destination object or array.
 */
function ObjectMapper(
  source: unknown,
  mapping: Mapping
): Record<string, unknown> | unknown[] | null | undefined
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
  mapping: Mapping
): TDestination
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
  mapping?: Mapping
): unknown {
  const destination = mapping === undefined ? undefined : destinationOrMapping
  const rules = (mapping ?? destinationOrMapping) as Mapping
  let result = destination

  for (const sourceKey of Object.keys(rules)) {
    const destinationKey = rules[sourceKey]
    const data = readKeyValue(source, sourceKey)
    result = writeKeyValue(result, destinationKey, data, {
      src: source,
      srcItem: source,
      srckey: sourceKey,
      destkey: destinationKey,
    })
  }

  return result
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
