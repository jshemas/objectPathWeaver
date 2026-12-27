import type { MappingContext, ParsedKey } from './types.js';
/** Applies defaults and transforms, then writes a value at a property token. */
export declare function setData(destination: unknown, key: ParsedKey | null, originalData: unknown, context: MappingContext): unknown;
/** Applies the configured transform to a value. */
export declare function applyTransform(data: unknown, destination: unknown, context: MappingContext): unknown;
/** Applies already-resolved default or transform data to a destination property. */
export declare function setResolvedData(originalTarget: unknown, key: ParsedKey | null, data: unknown, target: unknown, context: MappingContext): unknown;
