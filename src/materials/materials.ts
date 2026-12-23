import { createContext, useContext } from 'react'

export type MaterialKind = 'linear' | 'sheet'

/** Same shape in the browser and in the cloud (Supabase "materials" table). */
export interface SavedMaterial {
  id: string
  kind: MaterialKind
  name: string
  stock_length_mm: number | null
  sheet_width_mm: number | null
  sheet_length_mm: number | null
  kerf_mm: number | null
}

export type NewMaterial = Omit<SavedMaterial, 'id'>

/** How many materials the free version keeps in the browser. */
export const LOCAL_MATERIAL_LIMIT = 100

function isNumberOrNull(value: unknown): boolean {
  return value === null || (typeof value === 'number' && Number.isFinite(value))
}

export function isSavedMaterialList(value: unknown): value is SavedMaterial[] {
  return (
    Array.isArray(value) &&
    value.every((entry) => {
      const item = entry as Partial<SavedMaterial> | null
      return (
        typeof item === 'object' &&
        item !== null &&
        typeof item.id === 'string' &&
        (item.kind === 'linear' || item.kind === 'sheet') &&
        typeof item.name === 'string' &&
        isNumberOrNull(item.stock_length_mm) &&
        isNumberOrNull(item.sheet_width_mm) &&
        isNumberOrNull(item.sheet_length_mm) &&
        isNumberOrNull(item.kerf_mm)
      )
    })
  )
}

/** Adds a material, replacing one of the same kind and name, sorted by name. */
export function upsertMaterial(list: SavedMaterial[], material: SavedMaterial): SavedMaterial[] {
  const others = list.filter(
    (item) => !(item.kind === material.kind && item.name.toLocaleLowerCase('pt-BR') === material.name.toLocaleLowerCase('pt-BR')),
  )
  return [...others, material].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')).slice(0, LOCAL_MATERIAL_LIMIT)
}

export function describeMaterial(material: SavedMaterial): string {
  const size =
    material.kind === 'linear'
      ? material.stock_length_mm !== null
        ? `Barra de ${material.stock_length_mm} mm`
        : 'Barra'
      : material.sheet_width_mm !== null && material.sheet_length_mm !== null
        ? `Chapa de ${material.sheet_width_mm} × ${material.sheet_length_mm} mm`
        : 'Chapa'
  return material.kerf_mm !== null ? `${size} · corte de ${material.kerf_mm} mm` : size
}

export interface MaterialsState {
  /** 'cloud' for Premium subscribers, 'device' for everyone else. */
  where: 'device' | 'cloud'
  materials: SavedMaterial[]
  loading: boolean
  error: string | null
  addMaterial: (material: NewMaterial) => Promise<{ error: string | null }>
  removeMaterial: (id: string) => Promise<{ error: string | null }>
  /** Premium only: materials still saved on this device, not yet in the cloud. */
  deviceOnlyCount: number
  moveDeviceMaterialsToCloud: () => Promise<{ error: string | null }>
}

export const MaterialsContext = createContext<MaterialsState | null>(null)

export function useMaterials(): MaterialsState {
  const value = useContext(MaterialsContext)
  if (!value) throw new Error('useMaterials precisa estar dentro de <MaterialsProvider>.')
  return value
}
