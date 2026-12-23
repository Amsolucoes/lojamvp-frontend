import { Component, type ErrorInfo, type ReactNode } from 'react';
import { reportarErro } from './sentry';

interface Props {
  children: ReactNode;
  reportar?: (erro: unknown, extra?: Record<string, unknown>) => string;
  recarregar?: () => void;
  irParaInicio?: (caminho: string) => void;
}

interface Estado {
  quebrou: boolean;
  codigo: string | null;
}

// Rede de segurança do app inteiro: se algo quebrar ao desenhar a tela, em vez de tela branca mostra esta mensagem
// (e avisa o Sentry, se estiver ligado). O texto técnico do erro nunca aparece para o usuário.
export class ErrorBoundary extends Component<Props, Estado> {
  state: Estado = { quebrou: false, codigo: null };

  static getDerivedStateFromError(): Estado {
    return { quebrou: true, codigo: null };
  }

  componentDidCatch(erro: Error, info: ErrorInfo) {
    let codigo: string | null = null;
    try {
      codigo = (this.props.reportar ?? reportarErro)(erro, { componentStack: info.componentStack });
    } catch { /* falha ao reportar não pode esconder a tela de erro */ }
    this.setState({ codigo });
  }

  render() {
    if (!this.state.quebrou) return this.props.children;
    const recarregar = this.props.recarregar ?? (() => window.location.reload());
    const irParaInicio = this.props.irParaInicio ?? ((c: string) => window.location.assign(c));

    return (
      <div role="alert" style={{
        minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24,
        background: 'var(--bg, #0f1117)', color: 'var(--text-1, #f0f2ff)', fontFamily: 'system-ui, sans-serif',
      }}>
        <div style={{ maxWidth: 420, textAlign: 'center' }}>
          <h1 style={{ fontSize: 22, marginBottom: 12 }}>Algo deu errado</h1>
          <p style={{ color: 'var(--text-2, #9ba3c4)', lineHeight: 1.5, marginBottom: 20 }}>
            Tivemos um problema ao mostrar esta tela. Seus dados estão salvos. Tente recarregar a página; se continuar, fale com o suporte e informe o código abaixo.
          </p>
          {this.state.codigo && (
            <p style={{ fontSize: 13, color: 'var(--text-3, #5c6480)', marginBottom: 20 }}>Código de suporte: {this.state.codigo}</p>
          )}
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
            <button type="button" className="btn-primary" onClick={recarregar}>Recarregar a página</button>
            <button type="button" className="btn-secondary" onClick={() => irParaInicio('/')}>Voltar ao início</button>
          </div>
        </div>
      </div>
    );
  }
}
