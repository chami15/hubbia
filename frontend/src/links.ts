// Endereços públicos que o app cita. A política de privacidade é uma página pública e sem senha (deploy/privacidade/),
// fora do app de cada testador; daí ser endereço absoluto e configurável no build.
export const URL_PRIVACIDADE: string = import.meta.env.VITE_URL_PRIVACIDADE || 'https://hubbia.ia.br/privacidade'

// Vai junto do feedback (contexto técnico). O deploy preenche com o commit do build; local fica "dev".
export const VERSAO_APP: string = import.meta.env.VITE_VERSAO_APP || 'dev'
