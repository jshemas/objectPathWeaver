import type { ParsedKey } from './types.js'

/**
 * Splits a string on an unescaped delimiter.
 *
 * @param value The string to split.
 * @param delimiter The delimiter separating segments.
 * @returns The resulting segments with escaped delimiters unescaped.
 * @throws {RangeError} If the delimiter is empty.
 */
export function split(value: string, delimiter = '.'): string[] {
  if (delimiter.length === 0) {
    throw new RangeError('Delimiter must not be empty')
  }

  const result: string[] = []
  let segment = ''
  let index = 0

  while (index < value.length) {
    if (value[index] === '\\') {
      const next = value[index + 1]
      if (next === delimiter || next === '\\') {
        segment += next
        index += 2
        continue
      }

      segment += '\\'
      index += 1
      continue
    }

    if (value.startsWith(delimiter, index)) {
      result.push(segment)
      segment = ''
      index += delimiter.length
      continue
    }

    segment += value[index]
    index += 1
  }

  result.push(segment)
  return result
}

/**
 * Parses a source or destination path into property and array-index tokens.
 *
 * @param value The path string, or nullish input.
 * @param delimiter The delimiter separating path segments.
 * @returns Parsed path tokens, or null for nullish input.
 */
export function parse(value: string | null | undefined, delimiter = '.'): ParsedKey[] | null {
  if (value == null) {
    return null
  }

  const result: ParsedKey[] = []

  for (const segment of split(value, delimiter)) {
    let name = ''
    let nullable = false
    let index = 0

    while (index < segment.length) {
      const character = segment[index]

      if (character === '?') {
        nullable = true
        index += 1
        continue
      }

      if (character !== '[') {
        name += character
        index += 1
        continue
      }

      if (name.length > 0) {
        result.push({ name, ...(nullable ? { nulls: true } : {}) })
      }
      name = ''
      nullable = false

      const closingIndex = segment.indexOf(']', index + 1)
      if (closingIndex === -1) {
        name = segment.slice(index)
        break
      }

      const arrayIndex = segment.slice(index + 1, closingIndex)
      const add = segment[closingIndex + 1] === '+'
      result.push({ ix: arrayIndex, ...(add ? { add: true } : {}) })
      index = closingIndex + (add ? 2 : 1)
    }

    if (name.length > 0) {
      result.push({ name, ...(nullable ? { nulls: true } : {}) })
    }
  }

  return result
}
