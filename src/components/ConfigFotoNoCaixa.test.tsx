// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ConfigFotoNoCaixa } from './ConfigFotoNoCaixa';

const setExibir = vi.fn();
const sucesso = vi.fn();
const erro = vi.fn();
let exibir = true;

vi.mock('../context/AppContext', () => ({ useApp: () => ({ exibirFotoNoCaixa: exibir, setExibirFotoNoCaixa: setExibir }) }));
vi.mock('../context/ToastContext', () => ({ useToast: () => ({ sucesso, erro }) }));
const patch = vi.fn();
vi.mock('../services/api', () => ({ api: { patch: (...a: unknown[]) => patch(...a) } }));

beforeEach(() => { exibir = true; patch.mockReset(); setExibir.mockReset(); sucesso.mockReset(); erro.mockReset(); });
afterEach(cleanup);

describe('ConfigFotoNoCaixa', () => {
  it('mostra o estado atual da opção', () => {
    render(<ConfigFotoNoCaixa />);
    expect((screen.getByRole('checkbox') as HTMLInputElement).checked).toBe(true);
  });

  it('desligar chama a API, atualiza o contexto e avisa', async () => {
    patch.mockResolvedValue({ exibirFotoNoCaixa: false });
    render(<ConfigFotoNoCaixa />);
    fireEvent.click(screen.getByRole('checkbox'));
    await waitFor(() => expect(setExibir).toHaveBeenCalledWith(false));
    expect(patch).toHaveBeenCalledWith('/api/loja/exibir-foto-caixa', { exibir: false });
    expect(sucesso).toHaveBeenCalledWith(expect.stringMatching(/não aparece mais/));
  });

  it('ligar mostra o aviso de que aparece', async () => {
    exibir = false;
    patch.mockResolvedValue({ exibirFotoNoCaixa: true });
    render(<ConfigFotoNoCaixa />);
    fireEvent.click(screen.getByRole('checkbox'));
    await waitFor(() => expect(sucesso).toHaveBeenCalledWith(expect.stringMatching(/aparece no caixa/)));
    expect(patch).toHaveBeenCalledWith('/api/loja/exibir-foto-caixa', { exibir: true });
  });

  it('se a API falhar, mostra o erro e não muda o contexto', async () => {
    patch.mockRejectedValue(new Error('Sem permissão.'));
    render(<ConfigFotoNoCaixa />);
    fireEvent.click(screen.getByRole('checkbox'));
    await waitFor(() => expect(erro).toHaveBeenCalledWith('Sem permissão.'));
    expect(setExibir).not.toHaveBeenCalled();
  });
});
