import { randomUUID } from 'node:crypto'
import type { FastifyInstance } from 'fastify'
import { prisma } from '../db.js'
import { createOrderBodySchema, updateOrderBodySchema } from '../schemas.js'

function getOwnerToken(headerValue: string | string[] | undefined): string | undefined {
  if (Array.isArray(headerValue)) return headerValue[0]
  return headerValue
}

export async function registerOrderRoutes(app: FastifyInstance) {
  app.post('/api/orders', async (request, reply) => {
    const parsed = createOrderBodySchema.safeParse(request.body)
    if (!parsed.success) {
      return reply.code(400).send({ error: 'invalid_body', details: parsed.error.flatten() })
    }

    const existing = await prisma.order.findUnique({ where: { id: parsed.data.order.id } })
    if (existing) {
      return reply.code(409).send({ error: 'order_already_exists' })
    }

    const ownerToken = getOwnerToken(request.headers['x-owner-token']) ?? randomUUID()
    const { type, order } = parsed.data

    const created = await prisma.order.create({
      data: {
        id: order.id,
        type,
        ownerToken,
        name: order.name,
        payload: JSON.stringify(order),
      },
    })

    return reply.code(201).header('x-owner-token', ownerToken).send({
      id: created.id,
      type: created.type,
      ownerToken,
      order,
      updatedAt: created.updatedAt,
    })
  })

  app.get('/api/orders', async (request, reply) => {
    const ownerToken = getOwnerToken(request.headers['x-owner-token'])
    if (!ownerToken) {
      return reply.code(401).send({ error: 'missing_owner_token' })
    }

    const orders = await prisma.order.findMany({
      where: { ownerToken },
      orderBy: { updatedAt: 'desc' },
      select: { id: true, type: true, name: true, updatedAt: true },
    })

    return reply.send({ orders })
  })

  app.get('/api/orders/:id', async (request, reply) => {
    const ownerToken = getOwnerToken(request.headers['x-owner-token'])
    if (!ownerToken) {
      return reply.code(401).send({ error: 'missing_owner_token' })
    }

    const { id } = request.params as { id: string }
    const found = await prisma.order.findUnique({ where: { id } })
    if (!found || found.ownerToken !== ownerToken) {
      return reply.code(404).send({ error: 'order_not_found' })
    }

    return reply.send({
      id: found.id,
      type: found.type,
      order: JSON.parse(found.payload),
      updatedAt: found.updatedAt,
    })
  })

  app.put('/api/orders/:id', async (request, reply) => {
    const ownerToken = getOwnerToken(request.headers['x-owner-token'])
    if (!ownerToken) {
      return reply.code(401).send({ error: 'missing_owner_token' })
    }

    const { id } = request.params as { id: string }
    const found = await prisma.order.findUnique({ where: { id } })
    if (!found || found.ownerToken !== ownerToken) {
      return reply.code(404).send({ error: 'order_not_found' })
    }

    const parsed = updateOrderBodySchema.safeParse(request.body)
    if (!parsed.success) {
      return reply.code(400).send({ error: 'invalid_body', details: parsed.error.flatten() })
    }

    const { order } = parsed.data
    const updated = await prisma.order.update({
      where: { id },
      data: { name: order.name, payload: JSON.stringify(order) },
    })

    return reply.send({
      id: updated.id,
      type: updated.type,
      order,
      updatedAt: updated.updatedAt,
    })
  })

  app.delete('/api/orders/:id', async (request, reply) => {
    const ownerToken = getOwnerToken(request.headers['x-owner-token'])
    if (!ownerToken) {
      return reply.code(401).send({ error: 'missing_owner_token' })
    }

    const { id } = request.params as { id: string }
    const found = await prisma.order.findUnique({ where: { id } })
    if (!found || found.ownerToken !== ownerToken) {
      return reply.code(404).send({ error: 'order_not_found' })
    }

    await prisma.order.delete({ where: { id } })
    return reply.code(204).send()
  })
}
