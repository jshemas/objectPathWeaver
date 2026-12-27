import type { DestinationSpec, MappingContext } from './types.js';
/**
 * Applies a destination specification to a value and destination.
 *
 * @param destination The destination object or array to update.
 * @param key The destination path, descriptor, or list of destinations.
 * @param data The value to write.
 * @param context Source and mapping information used by defaults and transforms.
 * @returns The updated destination.
 */
export declare function setKeyValue(destination: unknown, key: DestinationSpec, data: unknown, context?: MappingContext): unknown | Promise<unknown>;
