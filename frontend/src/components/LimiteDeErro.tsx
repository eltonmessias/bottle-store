import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface Estado {
  erro: Error | null;
}

/**
 * Apanha um erro de renderização e mostra-o, em vez de deixar o ecrã em branco.
 *
 * Sem isto, um erro dentro de um componente desmonta a árvore toda do React e
 * fica só o fundo — ao balcão, parece que a app morreu. Assim, o resto da
 * aplicação (a barra, a navegação) continua de pé e há por onde sair.
 *
 * Tem de ser uma classe: o React só avisa componentes de classe quando a
 * renderização falha.
 */
export class LimiteDeErro extends Component<Props, Estado> {
  override state: Estado = { erro: null };

  static getDerivedStateFromError(erro: Error): Estado {
    return { erro };
  }

  override componentDidCatch(erro: Error, info: ErrorInfo) {
    // Fica na consola para quem for ver porquê.
    console.error('Erro ao mostrar o ecrã:', erro, info.componentStack);
  }

  override render() {
    const { erro } = this.state;
    if (!erro) {
      return this.props.children;
    }

    return (
      <div className="cartao" role="alert">
        <h2>Este ecrã não conseguiu abrir</h2>
        <p>
          A operação anterior pode ter sido gravada à mesma — confirme na lista de vendas antes de
          repetir.
        </p>
        <p className="etiqueta">{erro.message}</p>
        <div className="formulario__botoes">
          <button type="button" className="botao" onClick={() => this.setState({ erro: null })}>
            Tentar outra vez
          </button>
          <button
            type="button"
            className="botao botao--principal"
            onClick={() => window.location.reload()}
          >
            Recarregar a app
          </button>
        </div>
      </div>
    );
  }
}
