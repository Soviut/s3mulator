#!/usr/bin/env node
import { parseArgs } from 'node:util'
import { serve } from '@hono/node-server'
import { createApp } from '@/index'
import { parseBucketList } from '@/lib/bucket'
import { findUnwritableDirs } from '@/lib/writable'
import { MemoryStorage } from '@/storage/memory'

const { values } = parseArgs({
  options: {
    port: { type: 'string', short: 'p' },
    storage: { type: 'string', short: 's' },
    memory: { type: 'boolean', short: 'm' },
    quiet: { type: 'boolean', short: 'q' },
    bucket: { type: 'string', short: 'b', multiple: true },
    help: { type: 'boolean', short: 'h', default: false },
  },
})

if (values.help) {
  console.log(
    [
      'Usage: s3mulator [options]',
      '',
      'Options:',
      '  -p, --port <port>      Port to listen on            (default: 5300,     env: S3_PORT)',
      '  -s, --storage <path>   Directory to store objects   (default: ./s3-data, env: S3_STORAGE)',
      '  -m, --memory           Store objects in memory      (env: S3_MEMORY=true)',
      '  -q, --quiet            Suppress request logging     (env: S3_QUIET=true)',
      '  -b, --bucket <names>   Create buckets on startup    (env: S3_BUCKETS=a,b)',
      '                         Repeatable or comma-separated; existing buckets are kept',
      '  -h, --help             Show this help message',
    ].join('\n'),
  )
  process.exit(0)
}

if (values.memory && values.storage) {
  console.error('Error: --memory and --storage are mutually exclusive')
  process.exit(1)
}

// Flags take precedence over env vars; S3_MEMORY wins over S3_STORAGE when both come from env
const port = Number(values.port ?? process.env.S3_PORT ?? '5300')
const memory =
  values.memory || (!values.storage && process.env.S3_MEMORY === 'true')
const storagePath = values.storage ?? process.env.S3_STORAGE ?? './s3-data'
const storage = memory ? new MemoryStorage() : storagePath
const quiet = values.quiet || process.env.S3_QUIET === 'true'
const buckets = parseBucketList(
  values.bucket ?? (process.env.S3_BUCKETS ? [process.env.S3_BUCKETS] : []),
)

function fail(message: string): never {
  console.error(`Error: ${message}`)
  process.exit(1)
}

// Fail fast instead of on the first PUT, e.g. a volume written by a root-run container
if (!memory) {
  const unwritable = findUnwritableDirs(storagePath)
  if (unwritable.length > 0) {
    const uid = process.getuid?.()
    fail(
      [
        `storage is not writable by the current user${uid !== undefined ? ` (uid ${uid})` : ''}:`,
        ...unwritable.map((dir) => `  ${dir}`),
        uid !== undefined
          ? `Fix the ownership, e.g. chown -R ${uid}:${uid} ${storagePath}`
          : 'Fix the directory permissions and try again.',
      ].join('\n'),
    )
  }
}

let app: ReturnType<typeof createApp>
try {
  app = createApp({ storage, logging: !quiet, buckets })
} catch (err) {
  fail(err instanceof Error ? err.message : String(err))
}

const server = serve({ fetch: app.fetch, port }, () => {
  if (!quiet) {
    const storageLabel = memory ? 'memory' : storagePath
    console.log(
      `S3mulator running on http://localhost:${port} (storage: ${storageLabel})`,
    )
  }
})

// Node ignores SIGTERM when running as PID 1 (e.g. in a container) unless handled
let shuttingDown = false
const shutdown = () => {
  if (shuttingDown) process.exit(1) // second signal forces exit
  shuttingDown = true
  server.close(() => process.exit(0))
  if ('closeIdleConnections' in server) server.closeIdleConnections()
}
process.on('SIGTERM', shutdown)
process.on('SIGINT', shutdown)
