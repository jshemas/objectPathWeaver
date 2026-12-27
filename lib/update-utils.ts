/** Returns whether a value is Promise-like. */
export function isPromiseLike(value: unknown): value is Promise<unknown> {
  return typeof value === 'object'
    && value !== null
    && typeof (value as { then?: unknown }).then === 'function'
}

/** Returns whether a value can be used as an object destination. */
export function isObject(value: unknown): value is object {
  return value !== null && typeof value === 'object'
}

/** Checks whether an object has the given own property. */
export function hasOwn(value: object, key: PropertyKey): boolean {
  return Object.prototype.hasOwnProperty.call(value, key)
}

/** Reads a property from the source item corresponding to the current destination path. */
export function getSourceProperty(sourceItem: unknown, name: string): unknown {
  return isObject(sourceItem) && hasOwn(sourceItem, name)
    ? (sourceItem as Record<string, unknown>)[name]
    : undefined
}

/** Rejects property names that can traverse or modify JavaScript prototypes. */
export function isUnsafePropertyName(name: string): boolean {
  return name === '__proto__' || name === 'prototype' || name === 'constructor'
}
