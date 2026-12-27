import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import test from 'node:test'

const require = createRequire(import.meta.url)
const ObjectMapper = require('../dist/cjs/index.js')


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
