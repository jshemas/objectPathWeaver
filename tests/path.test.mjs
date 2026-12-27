import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import test from 'node:test'

const require = createRequire(import.meta.url)
const ObjectMapper = require('../dist/cjs/index.js')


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
