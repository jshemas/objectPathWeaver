/** Converts a mapped value using source and destination context. */
export type Transform = (data: unknown, source: unknown, destination: unknown, sourceKey: string | undefined, destinationKey: DestinationSpec, index?: number) => unknown | Promise<unknown>;
/** Produces a fallback value when the selected source value is nullish. */
export type DefaultFactory = (source: unknown, sourceKey: string | undefined, destination: unknown, destinationKey: DestinationSpec) => unknown | Promise<unknown>;
/** Describes a destination path and optional fallback or transform behavior. */
export interface DestinationDescriptor {
    /** The destination path or nested destination specification. */
    key: DestinationSpec;
    /** Converts the selected value before it is written. */
    transform?: Transform;
    /** Fallback value or factory used when the selected value is nullish. */
    default?: unknown;
}
/** A destination path, descriptor, list of destinations, or nullish target. */
export type DestinationSpec = string | DestinationDescriptor | readonly unknown[] | null | undefined;
/** Maps source paths to destination specifications. */
export type Mapping = Record<string, DestinationSpec>;
/** Controls passthrough and destination mutation behavior. */
export interface MapperOptions {
    /** Copies source properties that are not mentioned by the mapping. */
    passthrough?: boolean;
    /** Mutates a supplied destination instead of returning a copy. */
    mutation?: boolean;
}
/** Context supplied to destination defaults and transforms. */
export interface MappingContext {
    /** The source object being mapped. */
    src?: unknown;
    /** The source value corresponding to the current destination path. */
    srcItem?: unknown;
    /** The current array index, when a value is being written within an array. */
    arrayIndex?: number;
    /** The source path currently being read. */
    srckey?: string;
    /** The destination specification currently being applied. */
    destkey?: DestinationSpec;
    /** The current value transform. */
    transform?: Transform;
    /** The current nullish-value fallback. */
    default?: unknown;
}
/** A parsed property-name or array-index path token. */
export interface ParsedKey {
    /** Property name represented by this token. */
    name?: string;
    /** Whether a property token permits an explicit null value. */
    nulls?: boolean;
    /** Array index, with an empty string representing all indices. */
    ix?: string;
    /** Whether the array value should be appended. */
    add?: boolean;
}
