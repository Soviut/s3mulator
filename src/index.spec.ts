import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createApp } from '@/index'
import { MemoryStorage } from '@/storage/memory'

beforeEach(() => {
  vi.spyOn(console, 'log').mockImplementation(() => {})
})

afterEach(() => {
  vi.restoreAllMocks()
})

it('logs requests by default', async () => {
  const app = createApp({ storage: new MemoryStorage() })
  await app.request('/nonexistent')
  expect(console.log).toHaveBeenCalled()
})

it('suppresses logging when logging is false', async () => {
  const app = createApp({ storage: new MemoryStorage(), logging: false })
  await app.request('/nonexistent')
  expect(console.log).not.toHaveBeenCalled()
})

it('does not log health checks', async () => {
  const app = createApp({ storage: new MemoryStorage() })
  await app.request('/_health')
  expect(console.log).not.toHaveBeenCalled()
})

it('creates configured buckets on startup', async () => {
  const app = createApp({
    storage: new MemoryStorage(),
    logging: false,
    buckets: ['bucket-a', 'bucket-b'],
  })
  const res = await app.request('/bucket-b', { method: 'HEAD' })
  expect(res.status).toBe(200)
})

it('keeps existing objects when a configured bucket already exists', async () => {
  const storage = new MemoryStorage()
  storage.createBucket('documents')
  storage.putObject('documents', 'a.txt', Buffer.from('hi'), 'text/plain')

  const app = createApp({ storage, logging: false, buckets: ['documents'] })
  const res = await app.request('/documents/a.txt')
  expect(await res.text()).toBe('hi')
})

it('throws on an invalid bucket name without creating any buckets', () => {
  const storage = new MemoryStorage()
  expect(() =>
    createApp({ storage, logging: false, buckets: ['ok-bucket', 'Bad_Name'] }),
  ).toThrow(/Invalid bucket name "Bad_Name"/)
  expect(storage.bucketExists('ok-bucket')).toBe(false)
})
