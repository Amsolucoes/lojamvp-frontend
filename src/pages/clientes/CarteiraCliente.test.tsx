// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Cliente } from '../../types';

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() }));
const toast = vi.hoisted(() => ({ sucesso: vi.fn(), erro: vi.fn() }));
vi.mock('../../services/api', () => ({ api }));
vi.mock('../../context/AuthContext', () => ({ useAuth: () => ({ usuario: { role: 'admin' } }) }));
vi.mock('../../context/AppContext', () => ({ useApp: () => ({ temFinanceiro: false }) }));
vi.mock('../../context/ToastContext', () => ({ useToast: () => toast }));

import { CarteiraCliente, linkWhatsApp, mensagemCobrancaCarteira } from './CarteiraCliente';

const cliente = { id: 'c1', nome: 'Maria Silva', telefone: '67999990000' } as Cliente;
const dados = {
  saldo: 200, limite: null, disponivel: null,
  emAberto: [
    { vendaId: 'a', data: '2026-11-01T12:00:00Z', valor: 100, emAberto: 100 },
    { vendaId: 'b', data: '2026-11-10T12:00:00Z', valor: 50, emAberto: 30 },
    { vendaId: 'c', data: '2026-11-20T12:00:00Z', valor: 70, emAberto: 70 },
  ],
  movimentos: [],
};

beforeEach(() => {
  api.get.mockResolvedValue(dados);
  api.post.mockResolvedValue({ saldo: 100, quitado: false });
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });

async function abrirModal(onMudou = vi.fn()) {
  render(<CarteiraCliente cliente={cliente} nomeLoja="Loja X" onMudou={onMudou} />);
  fireEvent.click(await screen.findByText('Receber pagamento'));
  return onMudou;
}

describe('CarteiraCliente — receber pagamento', () => {
  it('recebendo 2 compras escolhidas manda as vendasIds, avisa e recarrega', async () => {
    const onMudou = await abrirModal();
    const caixinhas = screen.getAllByRole('checkbox');
    fireEvent.click(caixinhas[1]);
    fireEvent.click(caixinhas[2]);

    fireEvent.click(screen.getByText('Confirmar recebimento'));

    await waitFor(() => expect(api.post).toHaveBeenCalledTimes(1));
    const [url, pedido] = api.post.mock.calls[0];
    expect(url).toBe('/api/clientes/c1/carteira/pagamentos');
    expect(pedido).toMatchObject({ valor: 100, formaPagamento: 'pix', vendasIds: ['b', 'c'] });
    await waitFor(() => expect(toast.sucesso).toHaveBeenCalledWith('Recebido! Ainda falta R$ 100,00.'));
    expect(onMudou).toHaveBeenCalled();
    expect(api.get).toHaveBeenCalledTimes(2);   // carregou de novo depois de receber
    expect(screen.queryByText('Confirmar recebimento')).toBeNull();   // modal fechou
  });

  it('sem marcar nada o pedido é o de sempre (sem vendasIds) e quitar mostra a mensagem de quitado', async () => {
    api.post.mockResolvedValue({ saldo: 0, quitado: true });
    await abrirModal();

    fireEvent.click(screen.getByText('Confirmar recebimento'));

    await waitFor(() => expect(toast.sucesso).toHaveBeenCalledWith('Carteira quitada! O valor entrou no caixa.'));
    expect('vendasIds' in api.post.mock.calls[0][1]).toBe(false);
    expect(api.post.mock.calls[0][1].valor).toBe(200);
  });

  it('erro da API aparece no aviso e o modal continua aberto', async () => {
    api.post.mockRejectedValue(new Error('O valor passa do que falta nas compras escolhidas (R$ 30,00).'));
    await abrirModal();

    fireEvent.click(screen.getByText('Confirmar recebimento'));

    await waitFor(() => expect(toast.erro).toHaveBeenCalledWith('O valor passa do que falta nas compras escolhidas (R$ 30,00).'));
    expect(screen.getByText('Confirmar recebimento')).toBeTruthy();
  });

  it('cancelar fecha o modal sem enviar nada', async () => {
    await abrirModal();
    fireEvent.click(screen.getByText('Cancelar'));
    expect(screen.queryByText('Confirmar recebimento')).toBeNull();
    expect(api.post).not.toHaveBeenCalled();
  });
});

describe('cobrança por WhatsApp', () => {
  it('mensagem lista as compras em aberto e o link usa o DDI do Brasil', () => {
    const msg = mensagemCobrancaCarteira('Maria Silva', 'Loja X', dados);
    expect(msg).toContain('Olá, Maria!');
    expect(msg).toContain('01/11/2026');
    expect(linkWhatsApp('(67) 99999-0000', 'oi')).toBe('https://wa.me/5567999990000?text=oi');
  });
});
