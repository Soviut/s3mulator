import { afterAll } from 'vitest'
import { createApp } from '@/index'
import { S3mulator } from '@/s3mulator'
import { MemoryStorage } from '@/storage/memory'

export function createTestApp() {
  return createApp({ storage: new MemoryStorage(), logging: false })
}

export async function createTestServer(): Promise<string> {
  const s3 = new S3mulator({ storage: new MemoryStorage(), logging: false })
  const url = await s3.start()
  afterAll(() => s3.stop())
  return url
}
