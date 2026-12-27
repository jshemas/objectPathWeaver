import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import test from 'node:test'

const require = createRequire(import.meta.url)
const ObjectMapper = require('../dist/cjs/index.js')

test('maps nested object paths and preserves a supplied destination', () => {
  const destination = { existing: true }
  const result = ObjectMapper(
    { profile: { name: 'Ada' } },
    destination,
    { 'profile.name': 'user.displayName' }
  )

  assert.equal(result, destination)
  assert.deepEqual(result, { existing: true, user: { displayName: 'Ada' } })
})

test('passes through unmapped source properties', () => {
  const source = {
    id: 123,
    profile: { name: 'Ada', role: 'admin' },
  }
  const result = ObjectMapper(
    source,
    { 'profile.name': 'account.name' },
    { passthrough: true }
  )

  assert.deepEqual(result, {
    id: 123,
    profile: { name: 'Ada', role: 'admin' },
    account: { name: 'Ada' },
  })
  assert.notEqual(result, source)
})

test('supports boolean passthrough and merge passthrough without mutation', () => {
  const source = { id: 123, profile: { name: 'Ada', role: 'admin' } }
  const booleanResult = ObjectMapper(
    source,
    { 'profile.name': 'account.name' },
    true
  )
  assert.deepEqual(booleanResult, {
    id: 123,
    profile: { name: 'Ada', role: 'admin' },
    account: { name: 'Ada' },
  })

  const destination = { existing: true }
  const result = ObjectMapper(
    source,
    destination,
    { 'profile.name': 'account.name' },
    { passthrough: true, mutation: false }
  )

  assert.notEqual(result, destination)
  assert.deepEqual(destination, { existing: true })
  assert.deepEqual(result, {
    existing: true,
    id: 123,
    profile: { name: 'Ada', role: 'admin' },
    account: { name: 'Ada' },
  })
})

test('distinguishes mapping keys named passthrough or mutation from options', () => {
  assert.deepEqual(
    ObjectMapper(
      { passthrough: 'source-value', mutation: 'other-value' },
      { passthrough: 'result.passthrough', mutation: 'result.mutation' }
    ),
    {
      result: {
        passthrough: 'source-value',
        mutation: 'other-value',
      },
    }
  )

  assert.deepEqual(
    ObjectMapper(
      { passthrough: 'source-value', mutation: 'other-value' },
      { existing: true },
      { passthrough: 'result.passthrough', mutation: 'result.mutation' }
    ),
    {
      existing: true,
      result: {
        passthrough: 'source-value',
        mutation: 'other-value',
      },
    }
  )
})

test('passes through missing source properties into a supplied destination', () => {
  const source = { id: 123, profile: { name: 'Ada', role: 'admin' } }
  const destination = { profile: { name: 'existing' } }
  const result = ObjectMapper(
    source,
    destination,
    { 'profile.name': 'account.name' },
    { passthrough: true, mutation: true }
  )

  assert.equal(result, destination)
  assert.deepEqual(result, {
    profile: { name: 'existing', role: 'admin' },
    id: 123,
    account: { name: 'Ada' },
  })
})

test('fills matching destination keys with an empty mapping', () => {
  const destination = { foo: null, bar: null, x: null, y: null }
  const result = ObjectMapper(
    { foo: 1, bar: 2, baz: 3 },
    destination,
    {}
  )

  assert.equal(result, destination)
  assert.deepEqual(result, { foo: 1, bar: 2, x: null, y: null })
})

test('fills nested matching keys and supports non-mutating empty mappings', () => {
  const destination = {
    profile: { name: null, role: null },
    status: null,
  }
  const result = ObjectMapper(
    {
      profile: { name: 'Ada', active: true },
      status: 'active',
      ignored: 123,
    },
    destination,
    {},
    { mutation: false }
  )

  assert.notEqual(result, destination)
  assert.deepEqual(destination, {
    profile: { name: null, role: null },
    status: null,
  })
  assert.deepEqual(result, {
    profile: { name: 'Ada', role: null },
    status: 'active',
  })
})

test('combines empty-mapping key matching with passthrough', () => {
  const destination = { foo: null, bar: null, x: null }
  const result = ObjectMapper(
    { foo: 1, bar: 2, baz: 3, nested: { source: true } },
    destination,
    {},
    { passthrough: true }
  )

  assert.equal(result, destination)
  assert.deepEqual(result, {
    foo: 1,
    bar: 2,
    x: null,
    baz: 3,
    nested: { source: true },
  })
})

test('maps array paths and supports negative source indexes', () => {
  const result = ObjectMapper(
    { people: [{ name: 'Ada' }, { name: 'Grace' }] },
    { 'people[].name': 'names[]', 'people[-1].name': 'lastName' }
  )

  assert.deepEqual(result, { names: ['Ada', 'Grace'], lastName: 'Grace' })
})

test('aggregates nested array values into a flat array', () => {
  const source = {
    plans: [
      {
        planId: 1,
        services: [{ svcId: 100 }, { svcId: 200 }],
      },
      {
        planId: 2,
        services: [{ svcId: 300 }],
      },
    ],
  }

  const result = ObjectMapper(source, {
    'plans[].services': {
      key: '[]',
      transform: (services, _source, destination) => {
        for (const service of services) {
          destination.push(service.svcId)
        }
      },
    },
  })

  assert.deepEqual(result, [100, 200, 300])
})

test('omits missing wildcard values instead of returning null placeholders', () => {
  const source = {
    plans: [
      { services: [{ svcId: 100 }] },
      {},
      { services: [{ svcId: 300 }] },
    ],
  }

  assert.deepEqual(ObjectMapper.getKeyValue(source, 'plans[].services'), [
    [{ svcId: 100 }],
    [{ svcId: 300 }],
  ])
})

test('preserves explicit nulls while mapping across every array item', () => {
  const source = {
    source: [
      { some: 'value', empty: null },
      { some: 'value', empty: null },
      { some: 'value', empty: null },
    ],
  }

  const result = ObjectMapper(source, {
    'source[].some': 'destination[].some',
    'source[].empty': 'destination[].empty?',
  })

  assert.deepEqual(result, {
    destination: [
      { some: 'value', empty: null },
      { some: 'value', empty: null },
      { some: 'value', empty: null },
    ],
  })
})

test('does not create wildcard entries when the source array is empty', () => {
  const result = ObjectMapper([], {
    '[].file': {
      key: '[].file',
      transform: () => ({}),
    },
  })

  assert.deepEqual(result, undefined)
})

test('maps explicit null sub-array values and preserves them with nulls syntax', () => {
  const source = [{
    Id: 3,
    contents: [{ Id: 2, file: null }],
  }]

  const result = ObjectMapper(source, {
    '[].Id': '[].Id',
    '[].contents[].Id': '[].contents[].Id',
    '[].contents[].file': {
      key: '[].contents[].file?',
      transform: (value) => value,
      default: null,
    },
  })

  assert.deepEqual(result, [{
    Id: 3,
    contents: [{ Id: 2, file: null }],
  }])
})

test('broadcasts parent array values to nested child arrays', () => {
  const source = {
    pedido: {
      volumes: [
        { registro: 'abc', itens: [{ codigo: 1 }, { codigo: 5 }, { codigo: 6 }] },
        { registro: 'zpl', itens: [{ codigo: 3 }] },
      ],
    },
  }
  const result = ObjectMapper(source, {
    'pedido.volumes[].registro': 'pedido.volumes[].itens[].etiqueta',
  })

  assert.deepEqual(result, {
    pedido: {
      volumes: [
        {
          itens: [
            { etiqueta: 'abc' },
            { etiqueta: 'abc' },
            { etiqueta: 'abc' },
          ],
        },
        { itens: [{ etiqueta: 'zpl' }] },
      ],
    },
  })
})

test('broadcasts parent array values into an existing nested destination', () => {
  const source = {
    pedido: {
      volumes: [
        { registro: 'abc', itens: [{ codigo: 1 }, { codigo: 5 }, { codigo: 6 }] },
        { registro: 'zpl', itens: [{ codigo: 3 }] },
      ],
    },
  }
  const destination = {
    pedido: {
      volumes: [
        { registro: 'abc', itens: [{ codigo: 1 }, { codigo: 5 }, { codigo: 6 }] },
        { registro: 'zpl', itens: [{ codigo: 3 }] },
      ],
    },
  }
  const result = ObjectMapper(source, destination, {
    'pedido.volumes[].registro': 'pedido.volumes[].itens[].etiqueta',
  })

  assert.equal(result, destination)
  assert.deepEqual(result.pedido.volumes, [
    {
      registro: 'abc',
      itens: [
        { codigo: 1, etiqueta: 'abc' },
        { codigo: 5, etiqueta: 'abc' },
        { codigo: 6, etiqueta: 'abc' },
      ],
    },
    { registro: 'zpl', itens: [{ codigo: 3, etiqueta: 'zpl' }] },
  ])
})

test('maps entries from nested source arrays', () => {
  const source = {
    value: {
      segments: [
        {
          start: '2021-04-14T18:17:27.086Z',
          end: '2021-04-14T19:00:00.000Z',
          segments: [{ 'performanceCounters/processCpuPercentage': { avg: 22.9 } }],
        },
        {
          start: '2021-04-14T19:00:00.000Z',
          end: '2021-04-14T20:00:00.000Z',
          segments: [{ 'performanceCounters/processCpuPercentage': { avg: 23.51 } }],
        },
      ],
    },
  }

  const result = ObjectMapper(source, {
    'value.segments[].start': 'value[].start',
    'value.segments[].end': 'value[].end',
    'value.segments[].segments[].performanceCounters/processCpuPercentage.avg': {
      key: 'value[].cpu',
      transform: (cpu) => (Array.isArray(cpu) ? cpu[0] : cpu),
    },
  })

  assert.deepEqual(result, {
    value: [
      {
        start: '2021-04-14T18:17:27.086Z',
        end: '2021-04-14T19:00:00.000Z',
        cpu: 22.9,
      },
      {
        start: '2021-04-14T19:00:00.000Z',
        end: '2021-04-14T20:00:00.000Z',
        cpu: 23.51,
      },
    ],
  })
})

test('applies per-destination defaults and transforms without leaking options', () => {
  const result = ObjectMapper(
    { first: null, second: 'ok' },
    {
      first: { key: 'output.first', default: 'fallback', transform: (value) => value.toUpperCase() },
      second: 'output.second',
    }
  )

  assert.deepEqual(result, { output: { first: 'FALLBACK', second: 'ok' } })
})

test('awaits asynchronous transforms', async () => {
  const result = await ObjectMapper(
    { name: 'Ada' },
    {
      name: {
        key: 'profile.displayName',
        transform: async (value) => {
          await Promise.resolve()
          return String(value).toUpperCase()
        },
      },
    }
  )

  assert.deepEqual(result, { profile: { displayName: 'ADA' } })
})

test('awaits asynchronous transforms for wildcard array entries', async () => {
  const result = await ObjectMapper(
    { users: [{ id: 1 }, { id: 2 }] },
    {
      'users[].id': {
        key: 'ids[]',
        transform: async (value, _source, _destination, _sourceKey, _destinationKey, index) => {
          await Promise.resolve()
          return `${index}:${value}`
        },
      },
    }
  )

  assert.deepEqual(result, { ids: ['0:1', '1:2'] })
})

test('does not create wildcard destination entries for missing transformed values', () => {
  const result = ObjectMapper(
    { id: 123, body: 'Hello World' },
    {
      title: {
        key: 'shouldNotExist[].title',
        transform: (value) => value,
      },
      body: 'message',
    }
  )

  assert.deepEqual(result, { message: 'Hello World' })
})

test('allows a transform to produce a wildcard destination entry from a missing value', () => {
  const result = ObjectMapper(
    {},
    {
      title: {
        key: 'shouldExist[].title',
        transform: () => 'Unknown',
      },
    }
  )

  assert.deepEqual(result, { shouldExist: [{ title: 'Unknown' }] })
})

test('passes the current array index to transforms', () => {
  const source = {
    recommendations: [
      { enabled: 'TRUE' },
      { enabled: '' },
      { enabled: '' },
    ],
  }
  const indexes = []
  const result = ObjectMapper(source, {
    'recommendations[].enabled': {
      key: 'recommendations[].enabled',
      transform: (value, _source, _destination, _sourceKey, _destinationKey, index) => {
        indexes.push(index)
        return value === 'TRUE'
      },
    },
  })

  assert.deepEqual(indexes, [0, 1, 2])
  assert.deepEqual(result, {
    recommendations: [
      { enabled: true },
      { enabled: false },
      { enabled: false },
    ],
  })
})

test('passes undefined and nested array indexes to transforms as appropriate', () => {
  const source = {
    name: 'Ada',
    groups: [[{ value: 'a' }, { value: 'b' }], [{ value: 'c' }]],
  }
  const indexes = []
  const result = ObjectMapper(source, {
    name: {
      key: 'name',
      transform: (value, _source, _destination, _sourceKey, _destinationKey, index) => {
        indexes.push(index)
        return value
      },
    },
    'groups[][].value': {
      key: 'groups[][].value',
      transform: (value, _source, _destination, _sourceKey, _destinationKey, index) => {
        indexes.push(index)
        return value
      },
    },
  })

  assert.equal(indexes[0], undefined)
  assert.deepEqual(indexes.slice(1), [0, 1, 0])
  assert.deepEqual(result.groups, [[{ value: 'a' }, { value: 'b' }], [{ value: 'c' }]])
})

test('passes mapping context to default factories', () => {
  const result = ObjectMapper(
    { value: null },
    {
      value: {
        key: 'result',
        default: (source, sourceKey, destination) => {
          assert.equal(sourceKey, 'value')
          assert.deepEqual(destination, {})
          return source[sourceKey] ?? 'fallback'
        },
      },
    }
  )

  assert.deepEqual(result, { result: 'fallback' })
})

test('supports multiple destinations and append paths', () => {
  const result = ObjectMapper(
    { name: 'Ada' },
    { name: ['primary', 'names[]+'] }
  )

  assert.deepEqual(result, { primary: 'Ada', names: ['Ada'] })
})

test('aggregates multiple array sources into a flat communication array', () => {
  const source = [{
    person: {
      firstName: 'John',
      middleName: 'Michael',
      lastName: 'Doe',
    },
    contact: {
      phones: [{ type: 'cell', number: '999-888-7777' }],
      emailAddresses: [{ type: 'personal', email: 'johnnyd@gmailtest.com' }],
      addresses: [{ type: 'home', lineOne: '987 Home St.', city: 'Hometown' }],
    },
  }]

  const result = ObjectMapper(source, {
    '[].person.firstName': '[].firstName',
    '[].contact.phones[]': {
      key: '[].communication[]+',
      transform: (phone) => ({
        communicationMethod: 'Phone',
        communicationType: phone.type,
        phoneNumber: phone.number,
      }),
    },
    '[].contact.emailAddresses[]': {
      key: '[].communication[]+',
      transform: (email) => ({
        communicationMethod: 'EmailAddress',
        communicationType: email.type,
        emailAddress: email.email,
      }),
    },
    '[].contact.addresses[]': {
      key: '[].communication[]+',
      transform: (address) => ({
        communicationMethod: 'Address',
        communicationType: address.type,
        addressLineOne: address.lineOne,
        addressCity: address.city,
      }),
    },
  })

  assert.deepEqual(result, [{
    firstName: 'John',
    communication: [
      {
        communicationMethod: 'Phone',
        communicationType: 'cell',
        phoneNumber: '999-888-7777',
      },
      {
        communicationMethod: 'EmailAddress',
        communicationType: 'personal',
        emailAddress: 'johnnyd@gmailtest.com',
      },
      {
        communicationMethod: 'Address',
        communicationType: 'home',
        addressLineOne: '987 Home St.',
        addressCity: 'Hometown',
      },
    ],
  }])
})

test('exposes path helpers on the callable CommonJS export', () => {
  assert.equal(ObjectMapper.merge, ObjectMapper)
  assert.deepEqual(ObjectMapper.split('a\\.b.c'), ['a.b', 'c'])
  assert.deepEqual(ObjectMapper.parse('people[].name'), [
    { name: 'people' },
    { ix: '' },
    { name: 'name' },
  ])
  assert.deepEqual(ObjectMapper.parse('profile\\.username'), [
    { name: 'profile.username' },
  ])
  assert.equal(ObjectMapper.getKeyValue({ person: { name: 'Ada' } }, 'person.name'), 'Ada')
})

test('writes escaped dots as literal destination property names', () => {
  const result = ObjectMapper(
    {
      username: 'some value',
      name: 'some value',
    },
    {
      username: 'profile\\.username',
      name: 'profile\\.name',
    }
  )

  assert.deepEqual(result, {
    'profile.username': 'some value',
    'profile.name': 'some value',
  })
})

test('reads escaped dots as literal source property names', () => {
  const result = ObjectMapper(
    {
      'profile.username': 'Ada',
      'profile.name': 'Lovelace',
    },
    {
      'profile\\.username': 'account.username',
      'profile\\.name': 'account.name',
    }
  )

  assert.deepEqual(result, {
    account: {
      username: 'Ada',
      name: 'Lovelace',
    },
  })
})

test('rejects prototype-pollution paths in setKeyValue', () => {
  delete Object.prototype.polluted

  try {
    const destination = { existing: true }
    const result = ObjectMapper.setKeyValue(destination, '__proto__.polluted', 'yes')

    assert.equal(result, destination)
    assert.deepEqual(destination, { existing: true })
    assert.equal(({}).polluted, undefined)
  } finally {
    delete Object.prototype.polluted
  }
})

test('rejects prototype-pollution paths in the main mapper', () => {
  delete Object.prototype.polluted

  try {
    const result = ObjectMapper(
      { value: 'yes' },
      { value: '__proto__.polluted' }
    )

    assert.deepEqual(result, {})
    assert.equal(({}).polluted, undefined)
  } finally {
    delete Object.prototype.polluted
  }
})

test('rejects constructor and prototype path segments', () => {
  delete Object.prototype.polluted

  try {
    for (const path of [
      'constructor.prototype.polluted',
      'prototype.polluted',
    ]) {
      const destination = {}
      ObjectMapper.setKeyValue(destination, path, 'yes')
      assert.deepEqual(destination, {})
    }

    assert.equal(({}).polluted, undefined)
  } finally {
    delete Object.prototype.polluted
  }
})
