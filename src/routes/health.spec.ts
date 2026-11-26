import { describe, expect, it } from 'vitest'
import { createTestApp } from '@/lib/testHelpers'

describe('health route', () => {
  const app = createTestApp()

  it('GET /_health returns 200 ok', async () => {
    const res = await app.request('/_health')
    expect(res.status).toBe(200)
    expect(await res.text()).toBe('ok')
  })

  it('GET /_health/ returns 200 ok', async () => {
    const res = await app.request('/_health/')
    expect(res.status).toBe(200)
    expect(await res.text()).toBe('ok')
  })

  it('HEAD /_health returns 200', async () => {
    const res = await app.request('/_health', { method: 'HEAD' })
    expect(res.status).toBe(200)
  })
})
