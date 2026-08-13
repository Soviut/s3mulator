import type { AddressInfo } from 'node:net'
import { serve, type ServerType } from '@hono/node-server'
import { createApp, type AppConfig } from '@/index'

export interface S3mulatorOptions extends AppConfig {
  port?: number
}

export class S3mulator {
  private readonly options: S3mulatorOptions
  private server: ServerType | null = null
  private _url: string | null = null

  constructor(options: S3mulatorOptions = {}) {
    this.options = options
  }

  get url(): string {
    if (!this._url) throw new Error('S3mulator is not running — call start() first')
    return this._url
  }

  async start(): Promise<string> {
    if (this.server) throw new Error('S3mulator is already running')

    const app = createApp(this.options)

    this._url = await new Promise<string>((resolve) => {
      this.server = serve(
        { fetch: app.fetch, port: this.options.port ?? 0 },
        (info: AddressInfo) => resolve(`http://localhost:${info.port}`),
      )
    })

    return this._url
  }

  async stop(): Promise<void> {
    const server = this.server
    if (!server) return

    this.server = null
    this._url = null
    await new Promise<void>((resolve) => server.close(() => resolve()))
  }
}
