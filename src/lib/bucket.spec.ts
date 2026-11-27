import { describe, expect, it } from 'vitest'
import { bucketNameError, parseBucketList } from '@/lib/bucket'

describe('bucketNameError', () => {
  it.each(['documents', 'my-bucket', 'a.b.c', 'abc', 'x'.repeat(63), '123'])(
    'accepts %s',
    (name) => {
      expect(bucketNameError(name)).toBeNull()
    },
  )

  it.each([
    ['ab', '3-63'],
    ['x'.repeat(64), '3-63'],
    ['My-Bucket', 'lowercase'],
    ['my_bucket', 'lowercase'],
    ['-bucket', 'start and end'],
    ['bucket-', 'start and end'],
    ['my..bucket', 'adjacent dots'],
    ['192.168.1.1', 'IP address'],
    ['xn--bucket', 'reserved prefix'],
    ['bucket-s3alias', 'reserved suffix'],
  ])('rejects %s', (name, reason) => {
    expect(bucketNameError(name)).toContain(reason)
  })
})

describe('parseBucketList', () => {
  it('splits comma-separated values and flattens repeats', () => {
    expect(parseBucketList(['a,b', 'c'])).toEqual(['a', 'b', 'c'])
  })

  it('trims whitespace and drops empty entries', () => {
    expect(parseBucketList([' a , ,b,', ''])).toEqual(['a', 'b'])
  })
})
