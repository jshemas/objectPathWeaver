import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import test from 'node:test'

const require = createRequire(import.meta.url)
const ObjectMapper = require('../dist/cjs/index.js')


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
