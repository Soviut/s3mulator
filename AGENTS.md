# AGENTS.md

Guidelines for AI agents working in this repository.

## Project overview

- S3 emulator for local development, built with Hono and TypeScript
- Distributed as a CLI (`npx s3mulator`), a library, and a Docker image (`soviut/s3mulator`)
- Objects are stored as plain files on disk (default) or in memory (`--memory`)

## Key files

- `src/index.ts` — `createApp(config)` factory; wired up by `server.ts`
- `src/server.ts` — CLI entry point; parses flags and calls `createApp`
- `src/context.ts` — `AppEnv` type that carries typed variables (`storage`, `requestId`) through Hono context
- `src/router.ts` — thin wrapper that creates a `Hono<AppEnv>` instance
- `src/storage/index.ts` — `Storage` interface, `ObjectMeta`, and `ListResult` types
- `src/storage/disk.ts` — `DiskStorage` implementation; all disk I/O; no HTTP concerns
- `src/storage/memory.ts` — `MemoryStorage` implementation; backed by a `Map`, no disk I/O
- `src/lib/response.ts` — shared helpers for XML and error responses
- `src/lib/xml.ts` — S3 XML envelope builders
- `src/lib/bucket.ts` — S3 bucket name validation and comma-separated list parsing
- `src/lib/writable.ts` — `findUnwritableDirs()`; the CLI uses it to fail fast on storage it can't write to
- `src/lib/testHelpers.ts` — `createTestApp()` and `createTestServer()` for use in specs
- `src/middleware/logger.ts` — request logger (method, path, status, duration, byte size); colours only when stdout is a TTY and `hasColors()` allows (honours `NO_COLOR`)
- `src/middleware/presign.ts` — validates `X-Amz-Expires` on presigned requests; skips SigV4 verification
- `src/routes/` — one file per operation group: `bucket`, `object`, `list`, `batch-delete`, `health`

## Architecture

- Routes are registered in a specific order in `src/index.ts`: `list` and `batch-delete` before `bucket`, because all three share the `/:bucket` path and fall through via `next()` when their query params are absent
- `GET /_health` (and `/_health/`) returns `200 ok`; it is registered before all middleware so health checks are not logged. Underscores are invalid in bucket names, so it cannot collide with a bucket
- Route handlers that call `next()` are typed as `MiddlewareHandler<AppEnv, '/:bucket'>` from Hono
- `AppEnv.Variables` provides typed `c.get('storage')` and `c.get('requestId')` throughout all handlers
- `Storage` is an interface — `DiskStorage` and `MemoryStorage` both implement it; `createApp` accepts either a path string or a `Storage` instance

## Build

- Source uses `@/` path aliases (e.g. `@/storage/disk`) which TypeScript resolves at compile time
- `tsc` compiles to `dist/`; `tsc-alias` rewrites `@/` aliases to relative paths in the output — both steps are required, run via `npm run build`
- `npm run build` cleans `dist/` before compiling (`rm -rf dist`)
- Spec files and `src/lib/testHelpers.ts` are excluded from the build output
- `dist/server.js` has a `#!/usr/bin/env node` shebang and is the `bin` entry

## Docker

- `Dockerfile` is multi-stage: build stage compiles with `npm run build`; runtime stage installs production deps only and has no `USER` line, so it starts as root
- `docker-entrypoint.sh` (POSIX sh) is the `ENTRYPOINT`: as root it works out the storage directory (mirroring `server.ts` flag/env precedence), runs `chown -R node:node` on it only if `find ! -user node -print -quit` finds something, then `exec su-exec node node dist/server.js`. It skips the chown in memory mode, for `/`, or with `S3_SKIP_CHOWN=true`. Run with `--user`, it changes nothing and just `exec`s the server. Always `exec` so the server stays PID 1
- `docker exec` defaults to root because there is no `USER` line; the server process itself runs as `node`
- The image sets `S3_STORAGE=/data`; `S3_MEMORY=true` still works because env `S3_MEMORY` takes precedence over env `S3_STORAGE`
- The image `HEALTHCHECK` uses `wget` against `/_health` on `${S3_PORT:-5300}`
- On startup the CLI exits with a clear error if the storage root or a bucket directory isn't writable. In Docker this still covers `--user` runs and `S3_SKIP_CHOWN=true`
- `server.ts` handles SIGTERM/SIGINT so the server shuts down promptly as PID 1 in a container
- `.github/workflows/publish.yml` builds, smoke-tests, and pushes the image to Docker Hub on `v*.*.*` tags
- `scripts/docker-smoke-test.sh [image]` is the smoke test (fresh volume, root-owned volume fix, `--user`, memory mode, process user, prompt `docker stop`); run it locally after `docker build -t s3mulator:test .` (set `SMOKE_PORT` if 5300 is taken)

## Development commands

- `npm run dev` — run the server with live reload via `tsx watch`
- `npm run build` — compile to `dist/`
- `npm test` — run all tests
- `npm run check` — type-check without emitting
- `npm run test:dist` — check the built CLI and library entry points load (run by `prepublishOnly`)

## Testing

- Tests are written with Vitest and located alongside source files as `*.spec.ts`
- Unit tests use Hono's in-process `app.request()` — no server is started
- Integration tests in `src/aws-sdk.spec.ts` spin up a real server on a random port and use the AWS SDK against it
- `createTestApp()` and `createTestServer()` use `MemoryStorage` — no temp directories or cleanup needed
- Always pass `logging: false` when constructing apps in tests to suppress stdout noise; `src/index.spec.ts` is the exception as it tests logging behaviour directly

## Configuration

- `--port`/`-p` — port to listen on (default: `5300`, env: `S3_PORT`)
- `--storage`/`-s` — directory to store objects (default: `./s3-data`, env: `S3_STORAGE`)
- `--memory`/`-m` — use in-memory storage, lost on restart (env: `S3_MEMORY=true`)
- `--quiet`/`-q` — suppress request logging (env: `S3_QUIET=true`)
- `--bucket`/`-b` — create buckets on startup; repeatable and comma-separated (env: `S3_BUCKETS=a,b`). Flags replace the env var. No default — unset creates nothing
- `--storage` and `--memory` are mutually exclusive; the CLI errors and exits if both are passed as flags
- Flags take precedence over env vars; when both come from env, `S3_MEMORY=true` wins over `S3_STORAGE`
- `AppConfig.storage` accepts either a path string or a `Storage` instance
- `AppConfig.buckets` is validated then created by `createApp`, so the CLI, `S3mulator` and `createApp` all support it. `Storage.createBucket` must be idempotent — never wipe an existing bucket

## Conventions

- Response helpers (`xmlResponse`, `errorResponse`) live in `src/lib/response.ts` — add new ones there
- XML builders live in `src/lib/xml.ts` — keep them as pure string functions with no HTTP coupling
- Storage methods are synchronous — keep it that way; async adds complexity with no benefit at local dev scale
- Do not add SigV4 signature verification — it is intentionally skipped to avoid requiring real credentials
- New storage backends implement the `Storage` interface in `src/storage/index.ts`
