// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Produto } from '../../types';

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() }));
const toast = vi.hoisted(() => ({ sucesso: vi.fn(), erro: vi.fn() }));
vi.mock('../../services/api', () => ({ api }));
vi.mock('../../context/AuthContext', () => ({ useAuth: () => ({ usuario: { role: 'admin' } }) }));
vi.mock('../../context/ToastContext', () => ({ useToast: () => toast }));

const produto: Produto = {
  id: 'p1', nome: 'Camiseta Azul', categoria: 'Roupas', precoCusto: 20, precoVenda: 50,
  estoque: 10, estoqueMinimo: 1, codigoBarras: '789', ativo: true, criadoEm: '2026-01-01',
  tipoVenda: 'unidade', unidadeMedida: undefined,
} as Produto;

// Produto com variação, pra cobrir o caminho de bipar código de barras de uma variação
const produtoComVariacao = {
  id: 'p2', nome: 'Tênis Esportivo', categoria: 'Calçados', precoCusto: 80, precoVenda: 200,
  estoque: 5, estoqueMinimo: 1, ativo: true, criadoEm: '2026-01-01',
  tipoVenda: 'unidade', unidadeMedida: undefined,
  variacoes: [{ id: 'v1', ativo: true, codigoBarras: '999', estoque: 5, tamanho: '42' }],
} as Produto;

vi.mock('../../context/AppContext', () => ({
  useApp: () => ({
    produtos: [produto, produtoComVariacao], clientes: [], registrarVenda: vi.fn(), vendas: [], recarregar: vi.fn(),
    temProdutos: true, temServicos: false, soServicos: false, temFinanceiro: false,
    temCupomNaoFiscal: false, temFuncionarios: false, nomeLoja: 'Loja X',
    exibirFotoNoCaixa: false, fotosProdutoDisponivel: false,
  }),
}));

import { Caixa } from './Caixa';

beforeEach(() => {
  api.get.mockResolvedValue([]); // cobre todos os GETs de apoio feitos ao montar (serviços, funcionários, origens...) e "variações" do produto
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });

function renderCaixa() {
  return render(<MemoryRouter><Caixa /></MemoryRouter>);
}

describe('Caixa — carrinho', () => {
  it('ao adicionar um produto pela busca, a linha dele no carrinho fica destacada', async () => {
    renderCaixa();

    fireEvent.change(screen.getByPlaceholderText('Nome ou código de barras...'), { target: { value: 'Camiseta' } });
    fireEvent.mouseDown(await screen.findByText('Camiseta Azul'));

    const linha = (await screen.findAllByText('Camiseta Azul'))
      .map(el => el.closest('tr'))
      .find((tr): tr is HTMLTableRowElement => tr !== null);
    expect(linha?.classList.contains('cx-item-destacado')).toBe(true);
  });

  it('ao bipar o código de barras de uma variação, a linha também fica destacada', async () => {
    renderCaixa();

    const busca = screen.getByPlaceholderText('Nome ou código de barras...');
    fireEvent.change(busca, { target: { value: '999' } });
    fireEvent.keyDown(busca, { key: 'Enter' });

    const linha = (await screen.findAllByText(/Tênis Esportivo/))
      .map(el => el.closest('tr'))
      .find((tr): tr is HTMLTableRowElement => tr !== null);
    expect(linha?.classList.contains('cx-item-destacado')).toBe(true);
  });
});
