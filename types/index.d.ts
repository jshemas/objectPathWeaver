import { getKeyValue as readKeyValue } from './lib/select.js';
import { parse as parsePath, split as splitPath } from './lib/path.js';
import { setKeyValue as writeKeyValue } from './lib/update.js';
import type { Mapping, MapperOptions } from './lib/types.js';
/**
 * Maps values selected from a source object into destination paths.
 *
 * @param source The object from which values are selected.
 * @param mapping A record mapping source paths to destination specifications.
 * @returns The newly created destination object or array.
 */
declare function ObjectMapper(source: unknown, mapping: Mapping, options?: MapperOptions | boolean): Record<string, unknown> | unknown[] | null | undefined | Promise<unknown>;
/**
 * Maps values selected from a source object into an existing destination.
 *
 * @param source The object from which values are selected.
 * @param destination The object or array to update.
 * @param mapping A record mapping source paths to destination specifications.
 * @returns The updated destination.
 */
declare function ObjectMapper<TDestination>(source: unknown, destination: TDestination, mapping: Mapping, options?: MapperOptions | boolean): TDestination | Promise<TDestination>;
/** Exposes the mapper and its path and value helpers as a callable CommonJS API. */
declare const ObjectMapperWithHelpers: typeof ObjectMapper & {
    /** Alias for the ObjectMapper function. */
    merge: typeof ObjectMapper;
    /** Selects a value from a source using a dotted or indexed path. */
    getKeyValue: typeof readKeyValue;
    /** Writes a value to a destination using a destination specification. */
    setKeyValue: typeof writeKeyValue;
    /** Converts a path string into property and array-index tokens. */
    parse: typeof parsePath;
    /** Splits a string on a delimiter while honoring escaped delimiters. */
    split: typeof splitPath;
};
/** Exports the callable mapper with its helper methods. */
export = ObjectMapperWithHelpers;
