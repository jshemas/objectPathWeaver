import type { DefaultFactory, MappingContext, ParsedKey } from './types.js'
import { isObject, isPromiseLike, isUnsafePropertyName } from './update-utils.js'

/** Applies defaults and transforms, then writes a value at a property token. */
export function setData(
  destination: unknown,
  key: ParsedKey | null,
  originalData: unknown,
  context: MappingContext
): unknown {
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
export function applyTransform(
  data: unknown,
  destination: unknown,
  context: MappingContext
): unknown {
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

/** Applies already-resolved default or transform data to a destination property. */
export function setResolvedData(
  originalTarget: unknown,
  key: ParsedKey | null,
  data: unknown,
  target: unknown,
  context: MappingContext
): unknown {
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
