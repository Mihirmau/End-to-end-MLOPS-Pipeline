import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const projectRoot = fileURLToPath(new URL('..', import.meta.url))

describe('OpenAPI contract generation', () => {
  it('keeps the generated types and operation names in sync with the schema', () => {
    const result = spawnSync(process.execPath, ['scripts/generate-contracts.mjs', '--check'], {
      cwd: projectRoot,
      encoding: 'utf8',
    })

    expect(result.status, result.stderr || result.stdout).toBe(0)
  })
})
