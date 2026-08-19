import cors from '@fastify/cors'
import Fastify from 'fastify'
import { registerOrderRoutes } from './routes/orders.js'

export async function buildApp() {
  const app = Fastify({ logger: false })

  const allowedOrigins = (process.env.ALLOWED_ORIGINS ?? 'http://localhost:5173')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean)

  await app.register(cors, { origin: allowedOrigins })

  app.get('/health', async () => ({ status: 'ok' }))

  await registerOrderRoutes(app)

  return app
}
