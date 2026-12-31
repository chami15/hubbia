// Segura o que acabou de fechar na tela o tempo da animação de saída. Mora no escritório, e não dentro da janela, porque
// há muitos jeitos de fechar (✕, Esc, clicar fora, abrir outro painel) e todos só mudam o estado do escritório.
import { useEffect, useState } from 'react'

/** Igual ao tempo de `janela-desce` em janela.css. */
export const DURACAO_DA_SAIDA = 200

export function useSaida<T>(valor: T | null, ms: number): { valor: T | null; saindo: boolean } {
  const [retido, setRetido] = useState(valor)
  if (valor !== null && valor !== retido) setRetido(valor)
  const saindo = valor === null && retido !== null
  useEffect(() => {
    if (!saindo) return
    const t = setTimeout(() => setRetido(null), ms)
    return () => clearTimeout(t)
  }, [saindo, ms])
  return { valor: valor ?? retido, saindo }
}
