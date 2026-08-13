import { afterEach, describe, expect, it } from 'vitest'
import { S3mulator } from '@/s3mulator'
import { MemoryStorage } from '@/storage/memory'

describe('S3mulator', () => {
  let s3: S3mulator | undefined

  afterEach(async () => {
    await s3?.stop()
  })

  it('throws when accessing url before start', () => {
    s3 = new S3mulator()
    expect(() => s3!.url).toThrow(/not running/)
  })

  it('starts on an ephemeral port and serves requests', async () => {
    s3 = new S3mulator({ storage: new MemoryStorage(), logging: false })
    const url = await s3.start()

    expect(url).toMatch(/^http:\/\/localhost:\d+$/)
    expect(s3.url).toBe(url)

    const res = await fetch(`${url}/nonexistent`)
    expect(res.status).toBe(404)
  })

  it('throws when started twice', async () => {
    s3 = new S3mulator({ storage: new MemoryStorage(), logging: false })
    await s3.start()

    await expect(s3.start()).rejects.toThrow(/already running/)
  })

  it('stop is idempotent and clears the url', async () => {
    s3 = new S3mulator({ storage: new MemoryStorage(), logging: false })
    await s3.start()

    await s3.stop()
    await s3.stop()

    expect(() => s3!.url).toThrow(/not running/)
  })
})
