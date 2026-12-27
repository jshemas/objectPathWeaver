# object-path-weaver

Map values from nested object and array paths into a new or existing object. Define mappings with concise path strings, and optionally apply defaults or transforms to selected values.

## Contents

- [Features](#features)
- [Install](#install)
- [Quick start](#quick-start)
- [API](#api)
- [Passthrough and mutation](#passthrough-and-mutation)
- [Path syntax](#path-syntax)
- [Defaults and transforms](#defaults-and-transforms)
- [Helpers](#helpers)
- [TypeScript](#typescript)
- [Development](#development)
- [Security](#security)

## Features

- Read nested object properties and array values by path.
- Map array elements, select array indexes, and select object values with a wildcard.
- Write to nested destination paths, including array indexes and append targets.
- Apply per-mapping defaults and transform functions.
- Optionally pass unmapped source properties through to the destination.
- Import the callable API from CommonJS or JavaScript modules; TypeScript declarations are included.

## Install

```sh
npm install object-path-weaver
```

Requires Node.js 18 or later.

## Quick start

```js
const ObjectMapper = require('object-path-weaver')

const source = {
  profile: { name: 'Ada Lovelace' },
  users: [
    { id: 1, name: 'Ada' },
    { id: 2, name: 'Grace' },
  ],
}

const result = ObjectMapper(source, {
  'profile.name': 'account.displayName',
  'users[].id': 'userIds[]',
  'users[-1].name': 'latestUser',
})

console.log(result)
```

```text
{
  account: { displayName: 'Ada Lovelace' },
  userIds: [1, 2],
  latestUser: 'Grace'
}
```

With native JavaScript modules, use a default import:

```js
import ObjectMapper from 'object-path-weaver'
```

The mapping object uses source paths as keys and destination specifications as values. Unresolvable source paths are treated as `null`.

## API

| Call | Description |
| --- | --- |
| `ObjectMapper(source, mapping, options?)` | Creates a destination and applies the mapping rules. |
| `ObjectMapper(source, destination, mapping, options?)` | Applies the rules to a supplied destination and returns the result. |

The result is the mapped destination object or array. By default, an existing destination is mutated and returned by reference. With `mutation: false`, a copy is returned and the supplied destination is left unchanged. A call that uses an asynchronous transform returns a Promise that resolves to the final result.

Unresolvable source paths are read as `null`. Missing or `undefined` wildcard values are omitted unless a default or transform produces a value that should be written. A mapping is processed in object-key order.

### `ObjectMapper(source, mapping)`

Creates a destination and applies each mapping rule.

### `ObjectMapper(source, destination, mapping)`

Applies the rules to the supplied destination object or array and returns it.

```js
const destination = { status: 'active' }

ObjectMapper(
  { person: { name: 'Ada' } },
  destination,
  { 'person.name': 'user.name' }
)
```

`ObjectMapper.merge` is an alias for the main function.

### Passthrough and mutation

The mapping options control passthrough and destination mutation:

| Option | Default | Behavior |
| --- | --- | --- |
| `passthrough` | `false` | Copies source properties that are not mentioned in the mapping. |
| `mutation` | `true` | Mutates a supplied destination instead of returning a copy. |

Set `passthrough: true` to retain source properties that are not mentioned in the mapping:

```js
const result = ObjectMapper(
  { id: 123, profile: { name: 'Ada', role: 'admin' } },
  { 'profile.name': 'account.name' },
  { passthrough: true }
)

// {
//   id: 123,
//   profile: { name: 'Ada', role: 'admin' },
//   account: { name: 'Ada' },
// }
```

With an existing destination, passthrough adds missing source properties while keeping existing destination values:

```js
const destination = { status: 'active' }

ObjectMapper(
  { id: 123, status: 'draft' },
  destination,
  { id: 'userId' },
  { passthrough: true }
)

// destination: { status: 'active', id: 123, userId: 123 }
```

Pass `mutation: false` to return a copy instead of changing a supplied destination:

```js
const copy = ObjectMapper(
  { id: 123 },
  { status: 'active' },
  { id: 'userId' },
  { passthrough: true, mutation: false }
)

// copy: { status: 'active', id: 123, userId: 123 }
```

For the two-argument form, `true` is shorthand for `{ passthrough: true }`. For the three-argument form with an existing destination, a boolean fourth argument is shorthand for `{ mutation: false }` or `{ mutation: true }`.

In the two-argument form, `passthrough: true` clones the source before applying mappings. In the existing-destination form, passthrough adds missing source properties while preserving existing values. `mutation` only controls whether an explicitly supplied destination is changed; it has no destination to mutate in the two-argument form.

When a supplied destination and an empty mapping are used, keys with the same name in the
source and destination are copied automatically. Destination-only keys are preserved:

```js
const result = ObjectMapper(
  { foo: 1, bar: 2, baz: 3 },
  { foo: null, bar: null, x: null, y: null },
  {}
)

// { foo: 1, bar: 2, x: null, y: null }
```

Matching nested keys are also filled recursively. This behavior can be combined with
`passthrough: true`; passthrough then additionally adds unmatched source properties.

## Path syntax

Paths use `.` between object properties.

| Syntax | Meaning | Example |
| --- | --- | --- |
| `profile.name` | Read or write nested properties | `profile.name` |
| `users[0].name` | Select an array index | `users[0].name` |
| `users[-1].name` | Select from the end of a source array | `users[-1].name` |
| `users[].name` | Apply the next path segment to every array item | `users[].name` |
| `metadata.*` | Select all values under an object property | `metadata.*` |
| `items[]+` | Append a value to a destination array | `items[]+` |
| `nickname?` | Allow an explicit `null` at this destination property | `nickname?` |

Escape a delimiter to use it as part of a property name. For example, `'user\\.name'`
addresses a source or destination property literally named `user.name` instead of the
nested path `user.name`.

In JavaScript, escape the backslash itself when writing the path string:

```js
const result = ObjectMapper(
  { username: 'Ada' },
  { username: 'profile\\.username' }
)

// { 'profile.username': 'Ada' }
```

In JSON, the backslash must also be JSON-escaped, so the equivalent value is
`"profile\\.username"`.

Path segments named `__proto__`, `prototype`, or `constructor` are ignored for writes to prevent prototype-pollution paths.

### Object wildcards

Use `*` to select every value under an object property:

```js
const result = ObjectMapper(
  { metadata: { region: 'us-east', tier: 'standard' } },
  { 'metadata.*': 'labels[]' }
)

// { labels: ['us-east', 'standard'] }
```

### Array wildcards and null values

Explicit `null` values in wildcard arrays preserve their item positions. Missing or undefined
values are omitted, so add `?` to a destination property when `null` should be written:

```js
const result = ObjectMapper(
  { source: [{ empty: null }, { empty: null }] },
  { 'source[].empty': 'destination[].empty?' }
)

// {
//   destination: [
//     { empty: null },
//     { empty: null },
//   ],
// }
```

### Nested wildcards

Nested wildcards can propagate a parent array value to every item in a child array:

```js
const result = ObjectMapper(
  {
    orders: [
      { label: 'first', items: [{ id: 1 }, { id: 2 }] },
      { label: 'second', items: [{ id: 3 }] },
    ],
  },
  { 'orders[].label': 'orders[].items[].label' }
)

// {
//   orders: [
//     { items: [{ label: 'first' }, { label: 'first' }] },
//     { items: [{ label: 'second' }] },
//   ],
// }
```

### Mapping nested array levels

Array paths must include `[]` at each array level being mapped. For example,
this maps each segment into a separate destination entry. A transform can
unwrap a nested wildcard value when the destination property should be scalar:

```js
const result = ObjectMapper(
  {
    value: {
      segments: [
        {
          start: '2021-04-14T18:17:27.086Z',
          end: '2021-04-14T19:00:00.000Z',
          segments: [
            { 'performanceCounters/processCpuPercentage': { avg: 22.9 } },
          ],
        },
        {
          start: '2021-04-14T19:00:00.000Z',
          end: '2021-04-14T20:00:00.000Z',
          segments: [
            { 'performanceCounters/processCpuPercentage': { avg: 23.51 } },
          ],
        },
      ],
    },
  },
  {
    'value.segments[].start': 'value[].start',
    'value.segments[].end': 'value[].end',
    'value.segments[].segments[].performanceCounters/processCpuPercentage.avg': {
      key: 'value[].cpu',
      transform: (cpu) => (Array.isArray(cpu) ? cpu[0] : cpu),
    },
  }
)

// {
//   value: [
//     {
//       start: '2021-04-14T18:17:27.086Z',
//       end: '2021-04-14T19:00:00.000Z',
//       cpu: 22.9,
//     },
//     {
//       start: '2021-04-14T19:00:00.000Z',
//       end: '2021-04-14T20:00:00.000Z',
//       cpu: 23.51,
//     },
//   ],
// }
```

### Multiple destination paths

An array destination specification can write the same source value to multiple paths:

```js
const result = ObjectMapper(
  { name: 'Ada' },
  { name: ['displayName', 'searchName'] }
)

// { displayName: 'Ada', searchName: 'Ada' }
```

### Append destinations

Array wildcard reads can be combined and shaped with destination append paths:

```js
const result = ObjectMapper(
  [{
    contact: {
      phones: [{ type: 'cell', number: '555-0100' }],
      emailAddresses: [{ type: 'personal', email: 'ada@example.com' }],
    },
  }],
  {
    '[].contact.phones[]': {
      key: '[].communication[]+',
      transform: (phone) => ({
        method: 'Phone',
        type: phone.type,
        value: phone.number,
      }),
    },
    '[].contact.emailAddresses[]': {
      key: '[].communication[]+',
      transform: (email) => ({
        method: 'EmailAddress',
        type: email.type,
        value: email.email,
      }),
    },
  }
)

// [{
//   communication: [
//     { method: 'Phone', type: 'cell', value: '555-0100' },
//     { method: 'EmailAddress', type: 'personal', value: 'ada@example.com' },
//   ],
// }]
```

Use `[]+` to append array items instead of writing them by index. Nested array values read by `[]` paths are flattened for append destinations and flat wildcard destination writes.

### Flattened child arrays

When a transform handles nested wildcard values, it receives each nested array separately. This can be used to append values from multiple child arrays into one destination array:

```js
const result = ObjectMapper(
  {
    plans: [
      { services: [{ svcId: 100 }, { svcId: 200 }] },
      { services: [{ svcId: 300 }] },
    ],
  },
  {
    'plans[].services': {
      key: '[]',
      transform: (services, _source, destination) => {
        for (const service of services) {
          destination.push(service.svcId)
        }
      },
    },
  }
)

// [100, 200, 300]
```

## Defaults and transforms

Use a descriptor to provide a destination path, a fallback, and/or a transform. Defaults are used when the selected value is `null` or `undefined`; the transform receives the resulting value.

```js
const result = ObjectMapper(
  { name: null },
  {
    name: {
      key: 'profile.displayName',
      default: 'Unknown',
      transform: (value) => value.trim(),
    },
  }
)
```

A default can also be a function. It receives `(source, sourceKey, destination, destinationKey)`:

```js
const result = ObjectMapper(
  { firstName: 'Ada', lastName: 'Lovelace' },
  {
    lastName: {
      key: 'displayName',
      default: (source) => source.firstName,
      transform: (value, source) => `${value} ${source.lastName}`,
    },
  }
)
```

Transform functions receive `(value, source, destination, sourceKey, destinationKey, index)`. The destination argument is the current destination container at the point where the value is written. `index` is the current array index for values written by an array wildcard or specific index; it is `undefined` for values written outside an array.

Transforms may be asynchronous. When an asynchronous transform is used, `ObjectMapper` returns a Promise that resolves to the mapped result:

```js
const result = await ObjectMapper(
  { name: 'Ada Lovelace' },
  {
    name: {
      key: 'profile.displayName',
      transform: async (value) => value.toUpperCase(),
    },
  }
)

// { profile: { displayName: 'ADA LOVELACE' } }
```

Asynchronous array transforms are awaited in array order. Existing synchronous transforms continue to return results synchronously.

Wildcard destination arrays are not populated when the corresponding source array is empty. This prevents a transform for a missing array value from creating placeholder entries such as `[{}]`. For nested null values, add `?` to the destination property to preserve an explicit `null`:

```js
const result = ObjectMapper(
  [{ Id: 3, contents: [{ Id: 2, file: null }] }],
  {
    '[].Id': '[].Id',
    '[].contents[].Id': '[].contents[].Id',
    '[].contents[].file': {
      key: '[].contents[].file?',
      transform: (value) => value,
      default: null,
    },
  }
)

// [{ Id: 3, contents: [{ Id: 2, file: null }] }]
```

When a selected value is missing or null and no default is provided, nullish transformed results do not create an entry in a wildcard destination array. A transform that returns a non-null value can still create the entry:

```js
const result = ObjectMapper(
  { body: 'Hello World' },
  {
    title: {
      key: 'shouldNotExist[].title',
      transform: (value) => value,
    },
  }
)

// {}
```

```js
const result = ObjectMapper(
  { users: [{ active: 'TRUE' }, { active: '' }] },
  {
    'users[].active': {
      key: 'users[].active',
      transform: (value, source, destination, sourceKey, destinationKey, index) => {
        // index is 0, then 1
        return value === 'TRUE'
      },
    },
  }
)
```

## Helpers

The callable export also exposes:

- `ObjectMapper.getKeyValue(source, path)` reads a value using a source path.
- `ObjectMapper.setKeyValue(destination, key, value, context?)` writes a value using a destination specification.
- `ObjectMapper.parse(path, delimiter?)` parses a path into property and array-index tokens.
- `ObjectMapper.split(value, delimiter?)` splits a string while respecting escaped delimiters.

```js
ObjectMapper.getKeyValue(
  { people: [{ name: 'Ada' }, { name: 'Grace' }] },
  'people[].name'
)
// ['Ada', 'Grace']

ObjectMapper.parse('people[].name')
// [
//   { name: 'people' },
//   { ix: '' },
//   { name: 'name' },
// ]

ObjectMapper.split('profile\\.username.first')
// ['profile.username', 'first']

const destination = {}
ObjectMapper.setKeyValue(destination, 'account.name', 'Ada')
// destination is { account: { name: 'Ada' } }
```

`parse` and `split` also accept a custom delimiter:

```js
ObjectMapper.parse('people/[0]/name', '/')
// [
//   { name: 'people' },
//   { ix: '0' },
//   { name: 'name' },
// ]

ObjectMapper.split('first/second', '/')
// ['first', 'second']
```

Escaped delimiters, such as `a\\/b` for `/`, are preserved by `split` and parsed as literal property names.

## TypeScript

The package includes declarations for the mapper and helper types:

```ts
import ObjectMapper = require('object-path-weaver')
import type {
  DefaultFactory,
  Mapping,
  MappingContext,
  MapperOptions,
  Transform,
} from 'object-path-weaver/types'

const normalize: Transform = (value) => String(value).trim()
const mapping: Mapping = {
  name: {
    key: 'profile.name',
    default: 'Anonymous',
    transform: normalize,
  },
}

const options: MapperOptions = { passthrough: true }
const fallback: DefaultFactory = (source, sourceKey) =>
  sourceKey === 'name' ? 'Anonymous' : undefined

const result = ObjectMapper({ name: ' Ada ' }, mapping, options)
```

## Development

```sh
npm test
npm run eslint
```

The test suite uses Node.js's built-in test runner.

## Support

If object-path-weaver helps your project, please consider [sponsoring its maintenance](https://github.com/sponsors/jshemas). Sponsorship supports dependency updates, bug fixes, compatibility testing, documentation, and improvements to the library.

## License

This project is licensed under the MIT License. See [LICENSE](LICENSE).

## Security

See [SECURITY.md](SECURITY.md) for security reporting instructions.

When a mapping or helper writes to a destination, path segments named `__proto__`, `prototype`, or `constructor` are ignored to prevent prototype-pollution writes. Do not rely on unsafe property names as API paths.
