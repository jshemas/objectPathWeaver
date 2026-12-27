import type { MappingContext, ParsedKey } from './types.js';
/** Walks parsed destination tokens and delegates to object or array updates. */
export declare function updatePath(destination: unknown, data: unknown, keys: ParsedKey[], context: MappingContext): unknown;
