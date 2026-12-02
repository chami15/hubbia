// Espelha backend/routers/feedback.py. Sem LLM.
import { api } from './client'
import type { NovoFeedback } from '../types/feedback'

export async function enviarFeedback(f: NovoFeedback): Promise<{ id: number; recebido: boolean }> {
  return (await api.post('/feedback', f)).data
}
