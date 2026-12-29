// Separada do componente para o Fast Refresh (arquivo de componente só exporta componente) e para ser testada pura.
const VERSAO_ANTIGA = /dynamically imported module|Importing a module script failed|error loading dynamically|ChunkLoadError/i

/** Função pura (testável): o que dizer para cada falha. Nunca mostra a mensagem crua do erro nem a pilha. */
export function mensagemDaFalha(erro: Error): { texto: string; versaoNova: boolean } {
  if (VERSAO_ANTIGA.test(`${erro.name} ${erro.message}`)) {
    return { texto: 'Saiu uma versão nova do hubbia. Recarregue a página para continuar.', versaoNova: true }
  }
  return { texto: 'Esta parte do hubbia falhou. O resto continua funcionando; recarregar costuma resolver.', versaoNova: false }
}
