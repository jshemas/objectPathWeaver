import { parse } from './path.js'
import type { DestinationSpec, MappingContext, Transform } from './types.js'
import { updatePath } from './update-path.js'
import { setData } from './update-value.js'
import { isPromiseLike } from './update-utils.js'

/**
 * Applies a destination specification to a value and destination.
 *
 * @param destination The destination object or array to update.
 * @param key The destination path, descriptor, or list of destinations.
 * @param data The value to write.
 * @param context Source and mapping information used by defaults and transforms.
 * @returns The updated destination.
 */
export function setKeyValue(
  destination: unknown,
  key: DestinationSpec,
  data: unknown,
  context: MappingContext = {}
): unknown {
  return applySpec(destination, key, data, context)
}

/** Resolves destination descriptors and applies their path instructions. */
function applySpec(
  destination: unknown,
  spec: DestinationSpec,
  data: unknown,
  context: MappingContext,
  tupleAllowed = false
): unknown {
  if (isPromiseLike(destination)) {
    return destination.then((resolved) =>
      applySpec(resolved, spec, data, context, tupleAllowed),
    )
  }

  if (spec === null || spec === undefined) {
    return setData(destination, null, data, context)
  }

  if (typeof spec === 'string') {
    return updatePath(destination, data, parse(spec) ?? [], context)
  }

  if (Array.isArray(spec)) {
    const values = spec as readonly unknown[]
    if (tupleAllowed) {
      const [key, transform, defaultValue] = values
      return applySpec(destination, key as DestinationSpec, data, {
        ...context,
        ...(typeof transform === 'function' ? { transform: transform as Transform } : {}),
        ...(values.length > 2 ? { default: defaultValue } : {}),
      })
    }

    let result = destination
    for (const item of values) {
      result = applySpec(result, item as DestinationSpec, data, context, Array.isArray(item))
      if (isPromiseLike(result)) {
        const remainingItems = values.slice(values.indexOf(item) + 1)
        return remainingItems.reduce<Promise<unknown>>(
          (chain, remainingItem) => chain.then((resolved: unknown) =>
            applySpec(
              resolved,
              remainingItem as DestinationSpec,
              data,
              context,
              Array.isArray(remainingItem),
            )),
          result,
        )
      }
    }
    return result
  }

  const descriptor = spec as {
    key?: DestinationSpec
    transform?: unknown
    default?: unknown
  }
  if (!Object.prototype.hasOwnProperty.call(descriptor, 'key')) {
    return destination
  }

  return applySpec(destination, descriptor.key, data, {
    ...context,
    ...(typeof descriptor.transform === 'function'
      ? { transform: descriptor.transform as Transform }
      : {}),
    ...(Object.prototype.hasOwnProperty.call(descriptor, 'default')
      ? { default: descriptor.default }
      : {}),
  }, Array.isArray(descriptor.key))
}
