import { createRouter } from '@/router'

// Underscores are invalid in S3 bucket names, so /_health can never shadow a bucket
export const healthRouter = createRouter()

healthRouter.get('/_health', (c) => c.text('ok'))
healthRouter.get('/_health/', (c) => c.text('ok'))
