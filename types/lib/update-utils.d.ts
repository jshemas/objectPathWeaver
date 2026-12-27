/** Returns whether a value is Promise-like. */
export declare function isPromiseLike(value: unknown): value is Promise<unknown>;
/** Returns whether a value can be used as an object destination. */
export declare function isObject(value: unknown): value is object;
/** Checks whether an object has the given own property. */
export declare function hasOwn(value: object, key: PropertyKey): boolean;
/** Reads a property from the source item corresponding to the current destination path. */
export declare function getSourceProperty(sourceItem: unknown, name: string): unknown;
/** Rejects property names that can traverse or modify JavaScript prototypes. */
export declare function isUnsafePropertyName(name: string): boolean;
