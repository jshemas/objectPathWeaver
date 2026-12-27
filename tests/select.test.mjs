import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import test from 'node:test'

const require = createRequire(import.meta.url)
const ObjectMapper = require('../dist/cjs/index.js')


test('maps array paths and supports negative source indexes', () => {
  const result = ObjectMapper(
    { people: [{ name: 'Ada' }, { name: 'Grace' }] },
    { 'people[].name': 'names[]', 'people[-1].name': 'lastName' }
  )

  assert.deepEqual(result, { names: ['Ada', 'Grace'], lastName: 'Grace' })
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
