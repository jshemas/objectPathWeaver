import type { MappingContext, ParsedKey } from './types.js'
import { applyTransform, setData } from './update-value.js'
import {
  getSourceProperty,
  hasOwn,
  isObject,
  isPromiseLike,
  isUnsafePropertyName,
} from './update-utils.js'

/** Walks parsed destination tokens and delegates to object or array updates. */
export function updatePath(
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
): unknown {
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
): unknown {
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
    if (sourceArray?.length === 0) {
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
          updated, array, index + 1, data, remaining, sourceArray, context, destination,
        )
      }
    }
    return array.length > 0 ? array : destination
  })
}

/** Writes append values sequentially when their transforms are asynchronous. */
function applyArrayAddValues(
  array: unknown[],
  values: unknown[],
  startIndex: number,
  context: MappingContext,
  destination: unknown,
): unknown {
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
      array, startIndex, values, remaining, sourceArray, context, destination,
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
): unknown {
  for (let index = startIndex; index < values.length; index += 1) {
    const itemContext = sourceArray
      ? { ...context, srcItem: sourceArray[index], arrayIndex: index }
      : { ...context, arrayIndex: index }
    const updated = updateArrayIndex(array, index, values[index], remaining, itemContext)
    if (isPromiseLike(updated)) {
      return applyAsyncArrayIndexes(
        updated, array, index + 1, values, remaining, sourceArray, context, destination,
      )
    }
  }
  return array.length > 0 ? array : destination
}
