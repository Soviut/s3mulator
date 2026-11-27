# S3mulator

[![npm version](https://img.shields.io/npm/v/s3mulator)](https://www.npmjs.com/package/s3mulator)
[![npm downloads](https://img.shields.io/npm/dm/s3mulator)](https://www.npmjs.com/package/s3mulator)
[![Docker Hub](https://img.shields.io/docker/v/soviut/s3mulator?label=docker)](https://hub.docker.com/r/soviut/s3mulator)
[![license](https://img.shields.io/npm/l/s3mulator)](./LICENSE)

> Pronounced "sem-yoo-lator"

An S3 emulator for local development that can be run as a CLI, imported as a library, or run as a Docker container.

Supports common bucket and object operations, presigned URLs, and basic error handling.

## Installation

```bash
npm install s3mulator --save-dev
```

Then add a script to your `package.json`:

```json
{
  "scripts": {
    "s3": "s3mulator",
    "dev": "npm run s3 & npm run start"
  }
}
```

You can also run it directly:

```bash
npx s3mulator
```

## Configuration

CLI flags take precedence over environment variables.

### Flags

| Flag                   | Default     | Description                               |
| ---------------------- | ----------- | ----------------------------------------- |
| `-p, --port <port>`    | `5300`      | Port to listen on                         |
| `-s, --storage <path>` | `./s3-data` | Directory to store objects                |
| `-m, --memory`         |             | Store objects in memory (lost on restart) |
| `-q, --quiet`          |             | Suppress request logging                  |
| `-b, --bucket <names>` |             | Create buckets on startup (see below)     |
| `-h, --help`           |             | Show help and exit                        |

`--storage` and `--memory` are mutually exclusive as flags.

### Environment variables

| Variable     | Default     | Description                            |
| ------------ | ----------- | -------------------------------------- |
| `S3_PORT`    | `5300`      | Port to listen on                      |
| `S3_STORAGE` | `./s3-data` | Directory to store objects             |
| `S3_MEMORY`  | `false`     | Set to `true` to use in-memory storage |
| `S3_QUIET`   | `false`     | Set to `true` to suppress request logs |
| `S3_BUCKETS` |             | Comma-separated buckets to create      |

If both `S3_MEMORY=true` and `S3_STORAGE` are set, in-memory storage is used.

### Creating buckets on startup

By default no buckets exist until a client calls `CreateBucket`, as on real S3. To have buckets ready when the server starts, pass `--bucket` (repeatable or comma-separated) or set `S3_BUCKETS`:

```bash
npx s3mulator --bucket documents --bucket images
npx s3mulator --bucket documents,images
S3_BUCKETS=documents,images npx s3mulator
```

Buckets that already exist are left untouched, so this is safe with persistent storage. Invalid S3 bucket names are rejected at startup. `--bucket` flags replace `S3_BUCKETS` rather than adding to it.

Request logs are coloured only when writing to a terminal. Set `NO_COLOR=1` to disable colours entirely.

> [!WARNING]
> Add your storage directory to `.gitignore` to avoid committing uploaded files.

## Docker

Run s3mulator as a container without installing anything:

```bash
docker run -p 5300:5300 soviut/s3mulator
```

Objects are stored in `/data` inside the container. Mount a volume to keep them between runs:

```bash
docker run -p 5300:5300 -v s3-data:/data soviut/s3mulator
```

Flags and environment variables work the same as the CLI:

```bash
docker run -p 5300:5300 soviut/s3mulator --memory --quiet
docker run -p 5300:5300 -e S3_MEMORY=true -e S3_QUIET=true soviut/s3mulator
```

The server runs as the non-root `node` user (uid 1000). The container starts as root just long enough to give `node` ownership of the storage directory, then switches to `node` before starting the server. A volume left with root-owned files by an older setup that ran s3mulator as root (for example `npx s3mulator` in a stock `node` image) is fixed automatically on start. Later starts check ownership and skip the fix when nothing needs changing.

> [!NOTE]
> With a bind mount, this changes the owner of the host directory's files to uid 1000. Set `S3_SKIP_CHOWN=true` to turn the fix off.

If you run the container with `--user` (or `user:` in Compose), nothing is changed. If s3mulator then can't write to its storage directory, it exits at startup with an error listing the affected directories. Fix the ownership once, matching the uid you run as:

```bash
docker run --rm -v <volume>:/data alpine chown -R 1000:1000 /data
```

Images are published for `linux/amd64` and `linux/arm64`, tagged by version (for example `1.5.0`, `1.5` and `1`) and `latest`.

### Docker Compose

```yaml
services:
  s3:
    image: soviut/s3mulator
    ports:
      - '5300:5300'
    environment:
      S3_BUCKETS: documents
    volumes:
      - s3-data:/data

  app:
    build: .
    environment:
      S3_ENDPOINT: http://s3:5300
    depends_on:
      s3:
        condition: service_healthy

volumes:
  s3-data:
```

The image includes a health check, so `condition: service_healthy` waits until s3mulator is accepting requests.

Inside the Compose network, other services reach s3mulator at `http://s3:5300`. Presigned URLs embed the endpoint they were signed with, so if a browser on your machine will use them, sign them with a client whose endpoint is `http://localhost:5300` instead.

### Health check

`GET /_health` returns `200 ok`. Use it for Kubernetes probes or other health checkers. Health check requests are not logged.

## Usage

### Client configuration

```ts
import { S3Client } from '@aws-sdk/client-s3'

const s3 = new S3Client({
  endpoint: 'http://localhost:5300',
  region: 'us-east-1',
  credentials: { accessKeyId: 'local', secretAccessKey: 'local' },
  forcePathStyle: true, // required — avoids bucket.localhost subdomain routing
})
```

### Bucket operations

| Command               | Description                          |
| --------------------- | ------------------------------------ |
| `CreateBucketCommand` | Creates a bucket (directory on disk) |
| `HeadBucketCommand`   | Checks whether a bucket exists       |

### Object operations

| Command                | Description                                                         |
| ---------------------- | ------------------------------------------------------------------- |
| `PutObjectCommand`     | Uploads an object                                                   |
| `GetObjectCommand`     | Downloads an object                                                 |
| `HeadObjectCommand`    | Returns object metadata without a body                              |
| `DeleteObjectCommand`  | Deletes an object (idempotent — 204 even if the key does not exist) |
| `DeleteObjectsCommand` | Deletes multiple objects in one request                             |
| `ListObjectsV2Command` | Lists objects in a bucket; supports `Prefix` and `MaxKeys`          |

### Not supported (yet)

- Multipart uploads (`CreateMultipartUpload`, `UploadPart`, `CompleteMultipartUpload`)
- Object versioning
- Bucket lifecycle rules
- Object tagging
- S3 CORS configuration API (`PutBucketCors`, `GetBucketCors`)

### Presigned URLs

Generate a URL with the AWS SDK, then use it with any HTTP client.

To upload with a presigned URL:

```ts
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import { PutObjectCommand } from '@aws-sdk/client-s3'

// Generate a presigned upload URL
const uploadUrl = await getSignedUrl(
  s3,
  new PutObjectCommand({ Bucket: 'my-bucket', Key: 'photo.jpg' }),
  { expiresIn: 300 }, // seconds, 5 minutes
)

// Upload, no AWS credentials required
await fetch(uploadUrl, {
  method: 'PUT',
  body: file,
  headers: { 'Content-Type': 'image/jpeg' },
})
```

To download with a presigned URL:

```ts
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import { GetObjectCommand } from '@aws-sdk/client-s3'

// Generate a presigned download URL
const downloadUrl = await getSignedUrl(
  s3,
  new GetObjectCommand({ Bucket: 'my-bucket', Key: 'photo.jpg' }),
  { expiresIn: 300 }, // seconds, 5 minutes
)

// Fetch the object, no AWS credentials required
const res = await fetch(downloadUrl)
const blob = await res.blob()
```

#### Response header overrides

`GetObject` and `HeadObject` honour S3's response override parameters, which replace the headers stored with the object:

| SDK parameter                | Query parameter                | Header                |
| ---------------------------- | ------------------------------ | --------------------- |
| `ResponseContentType`        | `response-content-type`        | `Content-Type`        |
| `ResponseContentDisposition` | `response-content-disposition` | `Content-Disposition` |
| `ResponseContentLanguage`    | `response-content-language`    | `Content-Language`    |
| `ResponseContentEncoding`    | `response-content-encoding`    | `Content-Encoding`    |
| `ResponseCacheControl`       | `response-cache-control`       | `Cache-Control`       |
| `ResponseExpires`            | `response-expires`             | `Expires`             |

For example, to open a file inline in the browser with a known type:

```ts
const viewUrl = await getSignedUrl(
  s3,
  new GetObjectCommand({
    Bucket: 'my-bucket',
    Key: 'report',
    ResponseContentType: 'application/pdf',
    ResponseContentDisposition: 'inline',
  }),
  { expiresIn: 300 },
)
```

As on real S3, overrides only work on signed requests (a presigned URL or an `Authorization` header). An unsigned request that uses them returns `400 InvalidRequest`.

Presigned URLs are validated for expiry (`X-Amz-Expires`). Expired requests return `403 RequestExpired`.

SigV4 signature verification is intentionally skipped.

## Programmatic usage

For use in tests or scripts, `s3mulator` can be started and stopped from code instead of the CLI:

```ts
import { S3mulator } from 's3mulator'

const s3 = new S3mulator() // omit `port` to use an ephemeral one
const url = await s3.start() // e.g. http://localhost:54321

// ...point an S3 client at `url` / `s3.url`...

await s3.stop()
```

`S3mulator` accepts the same options as the CLI, plus `port`:

| Option    | Default          | Description                                         |
| --------- | ---------------- | --------------------------------------------------- |
| `port`    | random free port | Port to listen on                                   |
| `storage` | `./s3-data`      | Directory path, or a `Storage` instance (see below) |
| `logging` | `true`           | Log requests to the console                         |
| `buckets` | `[]`             | Buckets to create on startup                        |

For fully in-memory storage without touching disk, pass a `MemoryStorage` instance:

```ts
import { MemoryStorage } from 's3mulator'

const s3 = new S3mulator({ storage: new MemoryStorage() })
```

If you just need a raw [Hono](https://hono.dev) app (e.g. to test with `app.request(...)` instead of a real listening server), use `createApp` directly:

```ts
import { createApp, MemoryStorage } from 's3mulator'

const app = createApp({ storage: new MemoryStorage() })
const res = await app.request('/my-bucket', { method: 'PUT' })
```

## Tests

```bash
npm test
```

Integration tests use the AWS SDK S3 client to perform real S3 operations against the emulator to ensure compatibility.
