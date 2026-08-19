import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { buildApp } from '../src/app.js'
import { prisma } from '../src/db.js'

describe('rotas de pedidos', () => {
  beforeEach(async () => {
    await prisma.order.deleteMany()
  })

  afterAll(async () => {
    await prisma.$disconnect()
  })

  it('cria um pedido novo e gera um owner token quando nenhum é enviado', async () => {
    const app = await buildApp()
    const order = { id: 'order-1', name: 'Pedido teste', plans: [] }

    const response = await app.inject({
      method: 'POST',
      url: '/api/orders',
      payload: { type: 'linear', order },
    })

    expect(response.statusCode).toBe(201)
    const body = response.json()
    expect(body.order).toEqual(order)
    expect(body.ownerToken).toBeTruthy()
    await app.close()
  })

  it('rejeita criar pedido duplicado com o mesmo id', async () => {
    const app = await buildApp()
    const order = { id: 'order-2', name: 'Pedido teste', plans: [] }
    await app.inject({ method: 'POST', url: '/api/orders', payload: { type: 'linear', order } })

    const response = await app.inject({ method: 'POST', url: '/api/orders', payload: { type: 'linear', order } })
    expect(response.statusCode).toBe(409)
    await app.close()
  })

  it('lista apenas os pedidos do owner token informado', async () => {
    const app = await buildApp()
    const orderA = { id: 'order-a', name: 'A', plans: [] }
    const orderB = { id: 'order-b', name: 'B', plans: [] }

    const createA = await app.inject({ method: 'POST', url: '/api/orders', payload: { type: 'linear', order: orderA } })
    const tokenA = createA.json().ownerToken

    await app.inject({
      method: 'POST',
      url: '/api/orders',
      payload: { type: 'sheet', order: orderB },
      headers: { 'x-owner-token': 'outro-owner' },
    })

    const list = await app.inject({ method: 'GET', url: '/api/orders', headers: { 'x-owner-token': tokenA } })
    expect(list.statusCode).toBe(200)
    const body = list.json()
    expect(body.orders).toHaveLength(1)
    expect(body.orders[0].id).toBe('order-a')
    await app.close()
  })

  it('retorna 404 ao buscar pedido de outro owner', async () => {
    const app = await buildApp()
    const order = { id: 'order-c', name: 'C', plans: [] }
    const created = await app.inject({ method: 'POST', url: '/api/orders', payload: { type: 'linear', order } })
    void created

    const response = await app.inject({
      method: 'GET',
      url: '/api/orders/order-c',
      headers: { 'x-owner-token': 'token-errado' },
    })
    expect(response.statusCode).toBe(404)
    await app.close()
  })

  it('atualiza e depois remove um pedido', async () => {
    const app = await buildApp()
    const order = { id: 'order-d', name: 'D', plans: [] }
    const created = await app.inject({ method: 'POST', url: '/api/orders', payload: { type: 'linear', order } })
    const token = created.json().ownerToken

    const updatedOrder = { ...order, name: 'D atualizado' }
    const update = await app.inject({
      method: 'PUT',
      url: '/api/orders/order-d',
      headers: { 'x-owner-token': token },
      payload: { order: updatedOrder },
    })
    expect(update.statusCode).toBe(200)
    expect(update.json().order.name).toBe('D atualizado')

    const del = await app.inject({
      method: 'DELETE',
      url: '/api/orders/order-d',
      headers: { 'x-owner-token': token },
    })
    expect(del.statusCode).toBe(204)

    const getAfterDelete = await app.inject({
      method: 'GET',
      url: '/api/orders/order-d',
      headers: { 'x-owner-token': token },
    })
    expect(getAfterDelete.statusCode).toBe(404)
    await app.close()
  })
})
