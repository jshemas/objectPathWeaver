import { parse } from './path.js'
import type {
  DefaultFactory,
  DestinationSpec,
  MappingContext,
  ParsedKey,
  Transform,
} from './types.js'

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
): unknown | Promise<unknown> {
  return applySpec(destination, key, data, context)
}

/** Resolves destination descriptors and applies their path instructions. */
function applySpec(
  destination: unknown,
  spec: DestinationSpec,
  data: unknown,
  context: MappingContext,
  tupleAllowed = false
): unknown | Promise<unknown> {
  if (isPromiseLike(destination)) {
    return destination.then((resolved) => applySpec(resolved, spec, data, context, tupleAllowed))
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
            applySpec(resolved, remainingItem as DestinationSpec, data, context, Array.isArray(remainingItem))),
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

/** Walks parsed destination tokens and delegates to object or array updates. */
function updatePath(
  destination: unknown,
  data: unknown,
  keys: ParsedKey[],
  context: MappingContext
): unknown {
  if (keys.length === 0) {
    return setData(destination, null, data, context)
  }

  const [key, ...remaining] = keys
  if (key.name !== undefined) {
    return updateObject(destination, key, data, remaining, context)
  }

  if (key.ix !== undefined) {
    return updateArray(destination, key, data, remaining, context)
  }

  return destination
}

/** Updates a property and creates intermediate objects when required. */
function updateObject(
  destination: unknown,
  key: ParsedKey,
  data: unknown,
  remaining: ParsedKey[],
  context: MappingContext
): unknown | Promise<unknown> {
  if (key.name === undefined) {
    return destination
  }

  const name = key.name
  if (isUnsafePropertyName(name)) {
    return isObject(destination) ? destination : {}
  }

  if (remaining.length === 0) {
    return setData(destination, key, data, context)
  }

  const sourceItem = getSourceProperty(context.srcItem, name)
  const nextContext = {
    ...context,
    ...(sourceItem !== undefined ? { srcItem: sourceItem } : {}),
  }
  const current = isObject(destination) && hasOwn(destination, name)
    ? (destination as Record<string, unknown>)[name]
    : undefined
  const value = updatePath(current, data, remaining, nextContext)
  if (isPromiseLike(value)) {
    return value.then((resolved) => {
      if (resolved === null || resolved === undefined) {
        return destination
      }
      const result = isObject(destination) ? destination : {}
      Reflect.set(result, name, resolved)
      return result
    })
  }

  if (value === null || value === undefined) {
    return destination
  }

  const result = isObject(destination) ? destination : {}
  Reflect.set(result, name, value)
  return result
}

/** Updates an array index, distributes array data, or appends a value. */
function updateArray(
  destination: unknown,
  key: ParsedKey,
  data: unknown,
  remaining: ParsedKey[],
  context: MappingContext
): unknown | Promise<unknown> {
  const array = Array.isArray(destination) ? destination : []
  const sourceArray: unknown[] | null = Array.isArray(context.srcItem)
    ? context.srcItem as unknown[]
    : null

  if (key.add) {
    if (Array.isArray(data)) {
      const values = flattenArrayValues(data)
      return applyArrayAddValues(array, values, 0, context, destination)
    } else if (data !== null && data !== undefined) {
      const transformed = applyTransform(data, array, context)
      if (isPromiseLike(transformed)) {
        return transformed.then((resolved) => {
          if (resolved !== null && resolved !== undefined) {
            array.push(resolved)
          }
          return array.length > 0 ? array : destination
        })
      }
      if (transformed !== null && transformed !== undefined) {
        array.push(transformed)
      }
    }
    return array.length > 0 ? array : destination
  }

  if (key.ix !== '') {
    const index = Number.parseInt(key.ix ?? '', 10)
    if (!Number.isInteger(index) || index < 0) {
      return destination
    }
    const updated = updateArrayIndex(array, index, data, remaining, {
      ...context,
      arrayIndex: index,
    })
    if (isPromiseLike(updated)) {
      return updated.then(() => array.length > 0 ? array : destination)
    }
    return array.length > 0 ? array : destination
  }

  if (Array.isArray(data)) {
    const values = remaining.length === 0
      ? (typeof context.transform === 'function' && data.some(Array.isArray)
        ? data as unknown[]
        : flattenArrayValues(data))
      : data as unknown[]
    for (let index = 0; index < values.length; index += 1) {
      const itemContext = sourceArray
        ? { ...context, srcItem: sourceArray[index], arrayIndex: index }
        : { ...context, arrayIndex: index }
      const updated = updateArrayIndex(array, index, values[index], remaining, itemContext)
      if (isPromiseLike(updated)) {
        return applyAsyncArrayIndexes(
          updated,
          array,
          index + 1,
          values,
          remaining,
          sourceArray,
          context,
          destination,
        )
      }
    }
    return array.length > 0 ? array : destination
  }

  if (remaining.length > 0) {
    if (sourceArray && sourceArray.length === 0) {
      return destination
    }
    if (sourceArray && array.length === 0) {
      array.length = sourceArray.length
    }
    if (array.length > 0) {
      for (let index = 0; index < array.length; index += 1) {
        const itemContext = sourceArray
          ? { ...context, srcItem: sourceArray[index], arrayIndex: index }
          : { ...context, arrayIndex: index }
        const updated = updateArrayIndex(array, index, data, remaining, itemContext)
        if (isPromiseLike(updated)) {
          return applyRemainingArrayDataIndexes(
            updated,
            array,
            index + 1,
            data,
            remaining,
            sourceArray,
            context,
            destination,
          )
        }
      }
      return array.length > 0 ? array : destination
    }
  }

  const updated = updateArrayIndex(array, 0, data, remaining, {
    ...context,
    arrayIndex: 0,
  })
  if (isPromiseLike(updated)) {
    return updated.then(() => array.length > 0 ? array : destination)
  }
  return array.length > 0 ? array : destination
}

/** Flattens nested array values while preserving object and scalar items. */
function flattenArrayValues(data: unknown[]): unknown[] {
  const values: unknown[] = []

  for (const value of data) {
    if (Array.isArray(value)) {
      values.push(...flattenArrayValues(value))
    } else {
      values.push(value)
    }
  }

  return values
}

/** Updates one array entry, traversing any remaining destination path. */
function updateArrayIndex(
  destination: unknown[],
  index: number,
  data: unknown,
  remaining: ParsedKey[],
  context: MappingContext
): unknown[] | Promise<unknown[]> {
  const current = index < destination.length ? destination[index] : undefined
  const value = remaining.length > 0
    ? updatePath(current, data, remaining, context)
    : applyTransform(data, destination, context)

  if (isPromiseLike(value)) {
    return value.then((resolved) => {
      if (resolved !== null && resolved !== undefined) {
        destination[index] = resolved
      }
      return destination
    })
  }

  if (value !== null && value !== undefined) {
    destination[index] = value
  }

  return destination
}

/** Applies defaults and transforms, then writes a value at a property token. */
function setData(
  destination: unknown,
  key: ParsedKey | null,
  originalData: unknown,
  context: MappingContext
): unknown | Promise<unknown> {
  let data = originalData
  let target = destination
  const originalTarget = destination
  const hasDefault = Object.prototype.hasOwnProperty.call(context, 'default')

  if (hasDefault && (data === null || data === undefined)) {
    if (typeof context.default === 'function') {
      target = isObject(target) ? target : {}
      data = (context.default as DefaultFactory)(
        context.src,
        context.srckey,
        target,
        context.destkey
      )
      if (isPromiseLike(data)) {
        return data.then((resolved) => setResolvedData(
          destination,
          key,
          resolved,
          target,
          context,
        ))
      }
    } else {
      data = context.default
    }
  }

  if (typeof context.transform === 'function') {
    target = isObject(target) ? target : {}
    data = context.transform(
      data,
      context.src,
      target,
      context.srckey,
      context.destkey,
      context.arrayIndex
    )
    if (isPromiseLike(data)) {
      return data.then((resolved) => setResolvedData(
        destination,
        key,
        resolved,
        target,
        { ...context, transform: undefined },
      ))
    }
  }

  if (
    key?.name !== undefined &&
    !isUnsafePropertyName(key.name) &&
    data !== undefined &&
    (data !== null || key.nulls === true || (hasDefault && context.default === null))
  ) {
    const result = isObject(target) ? target : {}
    Reflect.set(result, key.name, data)
    target = result
  }

  if (key?.name !== undefined
    && (data === undefined
      || (data === null && key.nulls !== true && !(hasDefault && context.default === null)))) {
    return originalTarget
  }

  return target
}

/** Applies the configured transform to a value. */
function applyTransform(data: unknown, destination: unknown, context: MappingContext): unknown {
  return typeof context.transform === 'function'
    ? context.transform(
      data,
      context.src,
      destination,
      context.srckey,
      context.destkey,
      context.arrayIndex
    )
    : data
}

/** Continues array updates when one nested transform resolves asynchronously. */
function applyRemainingArrayDataIndexes(
  promise: Promise<unknown[]>,
  array: unknown[],
  startIndex: number,
  data: unknown,
  remaining: ParsedKey[],
  sourceArray: unknown[] | null,
  context: MappingContext,
  destination: unknown,
): Promise<unknown> {
  return promise.then(() => {
    for (let index = startIndex; index < array.length; index += 1) {
      const itemContext = sourceArray
        ? { ...context, srcItem: sourceArray[index], arrayIndex: index }
        : { ...context, arrayIndex: index }
      const updated = updateArrayIndex(array, index, data, remaining, itemContext)
      if (isPromiseLike(updated)) {
        return applyRemainingArrayDataIndexes(
          updated,
          array,
          index + 1,
          data,
          remaining,
          sourceArray,
          context,
          destination,
        )
      }
    }
    return array.length > 0 ? array : destination
  })
}

/** Writes a set of append values sequentially when their transforms are asynchronous. */
function applyArrayAddValues(
  array: unknown[],
  values: unknown[],
  startIndex: number,
  context: MappingContext,
  destination: unknown,
): unknown | Promise<unknown> {
  for (let index = startIndex; index < values.length; index += 1) {
    const value = values[index]
    if (value !== null && value !== undefined) {
      const transformed = applyTransform(value, array, context)
      if (isPromiseLike(transformed)) {
        return transformed.then((resolved) => {
          if (resolved !== null && resolved !== undefined) {
            array.push(resolved)
          }
          return applyArrayAddValues(array, values, index + 1, context, destination)
        })
      }
      if (transformed !== null && transformed !== undefined) {
        array.push(transformed)
      }
    }
  }
  return array.length > 0 ? array : destination
}

/** Continues wildcard array updates after an asynchronous entry resolves. */
function applyAsyncArrayIndexes(
  promise: Promise<unknown[]>,
  array: unknown[],
  startIndex: number,
  values: unknown[],
  remaining: ParsedKey[],
  sourceArray: unknown[] | null,
  context: MappingContext,
  destination: unknown,
): Promise<unknown> {
  return promise.then(() =>
    applyRemainingArrayIndexes(
      array,
      startIndex,
      values,
      remaining,
      sourceArray,
      context,
      destination,
    ),
  )
}

/** Updates remaining wildcard entries, switching to a Promise only for async transforms. */
function applyRemainingArrayIndexes(
  array: unknown[],
  startIndex: number,
  values: unknown[],
  remaining: ParsedKey[],
  sourceArray: unknown[] | null,
  context: MappingContext,
  destination: unknown,
): unknown | Promise<unknown> {
  for (let index = startIndex; index < values.length; index += 1) {
    const itemContext = sourceArray
      ? { ...context, srcItem: sourceArray[index], arrayIndex: index }
      : { ...context, arrayIndex: index }
    const updated = updateArrayIndex(array, index, values[index], remaining, itemContext)
    if (isPromiseLike(updated)) {
      return applyAsyncArrayIndexes(
        updated,
        array,
        index + 1,
        values,
        remaining,
        sourceArray,
        context,
        destination,
      )
    }
  }
  return array.length > 0 ? array : destination
}

/** Applies already-resolved default or transform data to a destination property. */
function setResolvedData(
  originalTarget: unknown,
  key: ParsedKey | null,
  data: unknown,
  target: unknown,
  context: MappingContext,
): unknown | Promise<unknown> {
  if (typeof context.transform === 'function') {
    const transformed = applyTransform(data, isObject(target) ? target : {}, context)
    if (isPromiseLike(transformed)) {
      return transformed.then((resolved) => setResolvedData(
        originalTarget,
        key,
        resolved,
        target,
        { ...context, transform: undefined },
      ))
    }
    data = transformed
  }

  const hasDefault = Object.prototype.hasOwnProperty.call(context, 'default')
  if (
    key?.name !== undefined &&
    !isUnsafePropertyName(key.name) &&
    data !== undefined &&
    (data !== null || key.nulls === true || (hasDefault && context.default === null))
  ) {
    const result = isObject(target) ? target : {}
    Reflect.set(result, key.name, data)
    target = result
  }

  if (key?.name !== undefined
    && (data === undefined
      || (data === null && key.nulls !== true && !(hasDefault && context.default === null)))) {
    return originalTarget
  }

  return target
}

function isPromiseLike(value: unknown): value is Promise<unknown> {
  return typeof value === 'object'
    && value !== null
    && typeof (value as { then?: unknown }).then === 'function'
}

/** Returns whether a value can be used as an object destination. */
function isObject(value: unknown): value is object {
  return value !== null && typeof value === 'object'
}

/** Checks whether an object has the given own property. */
function hasOwn(value: object, key: PropertyKey): boolean {
  return Object.prototype.hasOwnProperty.call(value, key)
}

/** Reads a property from the source item corresponding to the current destination path. */
function getSourceProperty(sourceItem: unknown, name: string): unknown {
  return isObject(sourceItem) && hasOwn(sourceItem, name)
    ? (sourceItem as Record<string, unknown>)[name]
    : undefined
}

/** Rejects property names that can traverse or modify JavaScript prototypes. */
function isUnsafePropertyName(name: string): boolean {
  return name === '__proto__' || name === 'prototype' || name === 'constructor'
}
