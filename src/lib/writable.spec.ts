import { chmodSync, mkdirSync, mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { findUnwritableDirs } from '@/lib/writable'

// root bypasses permission checks, so these tests are meaningless when run as root
const runningAsRoot = process.getuid?.() === 0

describe.skipIf(runningAsRoot)('findUnwritableDirs', () => {
  let root: string

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 's3mulator-writable-'))
  })

  afterEach(() => {
    chmodSync(root, 0o755)
    rmSync(root, { recursive: true, force: true })
  })

  it('returns nothing for a missing root', () => {
    expect(findUnwritableDirs(join(root, 'missing'))).toEqual([])
  })

  it('returns nothing when root and buckets are writable', () => {
    mkdirSync(join(root, 'documents'))
    expect(findUnwritableDirs(root)).toEqual([])
  })

  it('reports read-only bucket directories', () => {
    mkdirSync(join(root, 'documents'), { mode: 0o555 })
    mkdirSync(join(root, 'images'))
    expect(findUnwritableDirs(root)).toEqual([join(root, 'documents')])
  })

  it('reports a read-only root', () => {
    chmodSync(root, 0o555)
    expect(findUnwritableDirs(root)).toEqual([root])
  })
})
