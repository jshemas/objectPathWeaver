/**
 * Reads a value at a path from a source object.
 *
 * @param source The object to read from.
 * @param key The path to select.
 * @returns The selected value, or null when the path cannot be resolved.
 */
export declare function getKeyValue(source: unknown, key: string): unknown;
