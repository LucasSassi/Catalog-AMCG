export interface BatchRequest<T> {
  id: string
  run: () => Promise<T>
}

/** IDs aplicados e IDs que falharam em uma ação de curadoria. */
export interface BatchResult {
  applied: string[]
  failed: string[]
}
