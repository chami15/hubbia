import { useMutation } from '@tanstack/react-query'
import { enviarFeedback } from '../api/feedback'

// Nada a invalidar: o feedback não aparece em nenhuma tela do app (quem lê é o chefe, pelo deploy/feedbacks.sh).
export const useEnviarFeedback = () => useMutation({ mutationFn: enviarFeedback })
