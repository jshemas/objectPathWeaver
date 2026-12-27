import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import test from 'node:test'

const require = createRequire(import.meta.url)
const ObjectMapper = require('../dist/cjs/index.js')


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
