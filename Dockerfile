# syntax=docker/dockerfile:1

# --- build ---
FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
COPY tsconfig.json tsconfig.build.json ./
COPY src ./src
RUN npm run build

# --- runtime ---
FROM node:24-alpine
RUN apk add --no-cache su-exec
ENV NODE_ENV=production \
    S3_STORAGE=/data
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force
COPY --from=build /app/dist ./dist
COPY --chmod=755 docker-entrypoint.sh /usr/local/bin/
RUN mkdir /data && chown node:node /data
EXPOSE 5300
HEALTHCHECK --interval=10s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -qO- "http://127.0.0.1:${S3_PORT:-5300}/_health" || exit 1
ENTRYPOINT ["docker-entrypoint.sh"]
