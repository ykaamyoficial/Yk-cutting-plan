import 'dotenv/config'
import { buildApp } from './app.js'

const port = Number(process.env.PORT ?? 3001)

buildApp()
  .then((app) => app.listen({ port, host: '0.0.0.0' }))
  .then(() => {
    console.log(`Servidor rodando em http://localhost:${port}`)
  })
  .catch((error) => {
    console.error('Falha ao iniciar o servidor:', error)
    process.exit(1)
  })
