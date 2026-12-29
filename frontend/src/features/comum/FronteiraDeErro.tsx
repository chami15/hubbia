// Fronteira de erro (issue #46). Sem ela, um painel que quebrava derrubava o React inteiro: tela branca, prédio junto.
// O caso que mais vai acontecer com testador: a aba fica aberta, sai um deploy, o deploy apaga os arquivos antigos e o
// painel lazy pede um arquivo que não existe mais. Aqui a falha fica presa ao pedaço que quebrou, com uma saída.
// É class porque o React só oferece ErrorBoundary por class (não há hook para isso).
import { Component, type ErrorInfo, type ReactNode } from 'react'
import { mensagemDaFalha } from './mensagemDaFalha'

const CAIXA: React.CSSProperties = { color: '#f0b7ab', fontSize: 12, lineHeight: 1.5, padding: 12 }
const BOTAO: React.CSSProperties = {
  marginTop: 8, padding: '4px 10px', fontSize: 12, cursor: 'pointer', background: 'transparent',
  color: 'inherit', border: '1px solid currentColor', borderRadius: 4,
}

export class FronteiraDeErro extends Component<{ children: ReactNode }, { erro: Error | null }> {
  state: { erro: Error | null } = { erro: null }

  static getDerivedStateFromError(erro: Error) {
    return { erro }
  }

  componentDidCatch(erro: Error, info: ErrorInfo) {
    // no console fica o detalhe para depurar; na tela, só a frase de mensagemDaFalha
    console.error('[hubbia] parte da tela falhou:', erro, info.componentStack)
  }

  render() {
    if (!this.state.erro) return this.props.children
    const { texto } = mensagemDaFalha(this.state.erro)
    return (
      <div role="alert" style={CAIXA}>
        {texto}
        <div>
          <button type="button" style={BOTAO} onClick={() => location.reload()}>Recarregar a página</button>
        </div>
      </div>
    )
  }
}
