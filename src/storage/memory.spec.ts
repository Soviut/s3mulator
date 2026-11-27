import { describe, expect, it } from 'vitest'
import { MemoryStorage } from '@/storage/memory'

describe('MemoryStorage', () => {
  it('createBucket keeps the contents of an existing bucket', () => {
    const storage = new MemoryStorage()
    storage.createBucket('documents')
    storage.putObject('documents', 'a.txt', Buffer.from('hi'), 'text/plain')

    storage.createBucket('documents')

    expect(storage.getObject('documents', 'a.txt')?.data.toString()).toBe('hi')
  })
})
