# Contributing

Contributions to s3mulator are welcome! Please open an issue or submit a pull request with any improvements or bug fixes.

Follow the existing code style and include tests for any new features or bug fixes. Run `npm test` to ensure all tests pass before submitting.

## Dev Server

```bash
npm run dev
```

## Build

```bash
npm run build
```

## Tests

Runs unit and integration tests with ViTest.

```bash
npm test
```

## Docker

Build and run the image locally:

```bash
docker build -t s3mulator:dev .
docker run -p 5300:5300 s3mulator:dev
```

## Formatting

Linting with ESLint

```bash
npm run lint
```

Formatting with Prettier

```bash
npm run format
```

## Publishing

Releases are published to npm and Docker Hub automatically via GitHub Actions when a version tag is pushed.

Versions should be bumped according to semver, `patch` for bug fixes, `minor` for new features, and `major` for breaking changes.

To publish a new version:

1. Bump the version `npm version patch` (or `minor` / `major`)
2. Push the commit and its tag `git push --follow-tags`

The `v*.*.*` tag triggers the publish workflow, which runs two jobs in parallel:

- **npm** runs `prepublishOnly` (build, tests, then `test:dist` to check the built entry points load) before publishing. Provenance attestation is attached automatically via npm Trusted Publishers, so no `NPM_TOKEN` is required.
- **docker** builds the image, smoke-tests it (waits for healthy, then creates a bucket and writes and reads an object), and then pushes a multi-arch (`amd64` + `arm64`) image to `soviut/s3mulator` on Docker Hub, tagged with the version and `latest`. It needs the `DOCKERHUB_USERNAME` and `DOCKERHUB_TOKEN` repository secrets, where the token is a Docker Hub personal access token with Read & Write scope.
