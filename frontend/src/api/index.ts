import { httpApi } from './http'
import { mockApi } from './mock'
import type { Api } from './types'

export const isDemo = import.meta.env.VITE_DEMO === 'true'
export const api: Api = isDemo ? mockApi : httpApi
export { ApiError } from './http'
export type * from './types'
