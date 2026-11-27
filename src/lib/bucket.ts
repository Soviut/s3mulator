// S3 general purpose bucket naming rules:
// https://docs.aws.amazon.com/AmazonS3/latest/userguide/bucketnamingrules.html
const BUCKET_NAME = /^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/
const IP_ADDRESS = /^\d{1,3}(\.\d{1,3}){3}$/
const RESERVED_PREFIXES = ['xn--', 'sthree-', 'amzn-s3-demo-']
const RESERVED_SUFFIXES = [
  '-s3alias',
  '--ol-s3',
  '.mrap',
  '--x-s3',
  '--table-s3',
]

/** Returns a reason the name is invalid, or null if it is a valid S3 bucket name. */
export function bucketNameError(name: string): string | null {
  if (name.length < 3 || name.length > 63) return 'must be 3-63 characters long'
  if (!BUCKET_NAME.test(name)) {
    return 'must use only lowercase letters, numbers, dots and hyphens, and start and end with a letter or number'
  }
  if (name.includes('..')) return 'must not contain two adjacent dots'
  if (IP_ADDRESS.test(name)) return 'must not be formatted as an IP address'
  const prefix = RESERVED_PREFIXES.find((p) => name.startsWith(p))
  if (prefix) return `must not start with the reserved prefix "${prefix}"`
  const suffix = RESERVED_SUFFIXES.find((s) => name.endsWith(s))
  if (suffix) return `must not end with the reserved suffix "${suffix}"`
  return null
}

/** Splits comma-separated values (e.g. from repeated flags or an env var) into bucket names. */
export function parseBucketList(values: string[]): string[] {
  return values
    .flatMap((v) => v.split(','))
    .map((v) => v.trim())
    .filter(Boolean)
}
