import type { ParsedKey } from './types.js';
/**
 * Splits a string on an unescaped delimiter.
 *
 * @param value The string to split.
 * @param delimiter The delimiter separating segments.
 * @returns The resulting segments with escaped delimiters unescaped.
 * @throws {RangeError} If the delimiter is empty.
 */
export declare function split(value: string, delimiter?: string): string[];
/**
 * Parses a source or destination path into property and array-index tokens.
 *
 * @param value The path string, or nullish input.
 * @param delimiter The delimiter separating path segments.
 * @returns Parsed path tokens, or null for nullish input.
 */
export declare function parse(value: string | null | undefined, delimiter?: string): ParsedKey[] | null;
