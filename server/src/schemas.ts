import { z } from 'zod'

export const orderTypeSchema = z.enum(['linear', 'sheet'])
export type OrderType = z.infer<typeof orderTypeSchema>

/**
 * Corpo do pedido em si (CuttingOrder ou SheetCuttingOrder do frontend).
 * Validado apenas no envelope (id/name/plans) e persistido como veio —
 * a forma detalhada dos planos é responsabilidade do domínio no frontend.
 */
const orderPayloadSchema = z
  .object({
    id: z.string().min(1),
    name: z.string(),
    plans: z.array(z.record(z.string(), z.unknown())),
  })
  .passthrough()

export const createOrderBodySchema = z.object({
  type: orderTypeSchema,
  order: orderPayloadSchema,
})

export const updateOrderBodySchema = z.object({
  order: orderPayloadSchema,
})
