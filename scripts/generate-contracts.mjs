import { readFileSync, writeFileSync } from 'node:fs'

const source = new URL('../openapi/fairlend.openapi.json', import.meta.url)
const target = new URL('../src/types/api.generated.ts', import.meta.url)
const spec = JSON.parse(readFileSync(source, 'utf8'))

function typeOf(schema) {
  if (schema.$ref) return schema.$ref.split('/').at(-1)
  if (schema.enum) return schema.enum.map((v) => JSON.stringify(v)).join(' | ')
  if (schema.anyOf) return schema.anyOf.map(typeOf).join(' | ')
  if (schema.type === 'array') return 'Array<' + typeOf(schema.items) + '>'
  if (schema.type === 'integer') return 'number'
  if (['string', 'number', 'boolean', 'null'].includes(schema.type)) return schema.type
  if (schema.type === 'object') {
    if (!schema.properties) return 'Record<string, unknown>'
    const lines = Object.entries(schema.properties).map(
      ([key, field]) =>
        '  ' +
        JSON.stringify(key) +
        (schema.required?.includes(key) ? '' : '?') +
        ': ' +
        typeOf(field),
    )
    return '{\n' + lines.join('\n') + '\n}'
  }
  return 'unknown'
}

const definitions = Object.entries(spec.components.schemas).map(
  ([name, schema]) => 'export type ' + name + ' = ' + typeOf(schema),
)
const operations = Object.entries(spec.paths).flatMap(([path, methods]) =>
  Object.keys(methods)
    .filter((m) => ['get', 'post'].includes(m))
    .map((m) => JSON.stringify(m.toUpperCase() + ' ' + path)),
)
const result =
  '// Generated from the backend OpenAPI export. Run npm run generate:contracts.\n\n' +
  definitions.join('\n\n') +
  '\n\nexport type BackendOperation =\n  | ' +
  operations.join('\n  | ') +
  '\n'
if (process.argv.includes('--check')) {
  if (readFileSync(target, 'utf8').replaceAll('\r\n', '\n') !== result)
    throw new Error('Generated API types are stale.')
} else writeFileSync(target, result)
