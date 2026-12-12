// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ErrorBoundary } from './ErrorBoundary';

afterEach(cleanup);

function Quebrada(): JSX.Element { throw new Error('quebrou ao renderizar'); }

describe('ErrorBoundary', () => {
  it('sem erro, mostra os filhos normalmente', () => {
    render(<ErrorBoundary><p>tudo certo</p></ErrorBoundary>);
    expect(screen.getByText('tudo certo')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('se a árvore quebrar, mostra a tela amigável em português (sem tela branca) com código de suporte', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const reportar = vi.fn(() => 'abc12345');
    render(<ErrorBoundary reportar={reportar}><Quebrada /></ErrorBoundary>);

    const alerta = screen.getByRole('alert');
    expect(alerta.textContent).toContain('Algo deu errado');
    expect(alerta.textContent).toContain('Código de suporte: abc12345');
    expect(screen.getByRole('button', { name: /Recarregar/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Voltar ao início/i })).toBeTruthy();
    // não vaza a mensagem técnica para o usuário
    expect(alerta.textContent).not.toContain('quebrou ao renderizar');
  });

  it('reporta o erro uma vez, com a pilha de componentes', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const reportar = vi.fn(() => 'x');
    render(<ErrorBoundary reportar={reportar}><Quebrada /></ErrorBoundary>);

    expect(reportar).toHaveBeenCalledTimes(1);
    const [erro, extra] = reportar.mock.calls[0] as unknown as [Error, { componentStack?: string }];
    expect(erro.message).toBe('quebrou ao renderizar');
    expect(typeof extra.componentStack).toBe('string');
  });

  it('botão Recarregar recarrega a página e Voltar ao início vai para a raiz', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const recarregar = vi.fn(), irPara = vi.fn();
    render(<ErrorBoundary reportar={() => 'x'} recarregar={recarregar} irParaInicio={irPara}><Quebrada /></ErrorBoundary>);

    fireEvent.click(screen.getByRole('button', { name: /Recarregar/i }));
    fireEvent.click(screen.getByRole('button', { name: /Voltar ao início/i }));
    expect(recarregar).toHaveBeenCalledTimes(1);
    expect(irPara).toHaveBeenCalledWith('/');
  });

  it('se o próprio reporte falhar, a tela amigável aparece mesmo assim', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    render(<ErrorBoundary reportar={() => { throw new Error('sentry fora'); }}><Quebrada /></ErrorBoundary>);
    expect(screen.getByRole('alert').textContent).toContain('Algo deu errado');
  });
});
