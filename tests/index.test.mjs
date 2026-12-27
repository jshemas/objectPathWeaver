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
