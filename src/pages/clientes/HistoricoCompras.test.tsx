// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { HistoricoCompras, ItensDaCompra, comprasDoCliente, naCarteira } from './HistoricoCompras';
import type { ItemVenda, Venda } from '../../types';

afterEach(cleanup);

const item = (extra: Partial<ItemVenda> = {}): ItemVenda => ({
  id: 'i1', produtoId: 'p1', nomeProduto: 'Brinco', quantidade: 2, precoUnitario: 10, subtotal: 20, ...extra,
});

const venda = (extra: Partial<Venda> = {}): Venda => ({
  id: 'v1', clienteId: 'c1', nomeCliente: 'Ana', total: 20, desconto: 0, totalFinal: 20,
  formaPagamento: 'pix', criadaEm: '2026-12-01T15:00:00Z', itens: [item()], ...extra,
} as Venda);

describe('comprasDoCliente', () => {
  it('traz só as compras do cliente, da mais recente para a mais antiga', () => {
    const antiga = venda({ id: 'a', criadaEm: '2026-11-01T12:00:00Z' });
    const nova = venda({ id: 'b', criadaEm: '2026-12-05T12:00:00Z' });
    const media = venda({ id: 'c', criadaEm: '2026-11-20T12:00:00Z' });
    const deOutro = venda({ id: 'd', clienteId: 'c2' });
    expect(comprasDoCliente([antiga, nova, deOutro, media], 'c1').map(v => v.id)).toEqual(['b', 'c', 'a']);
  });

  it('cliente sem compras devolve lista vazia', () => {
    expect(comprasDoCliente([venda()], 'outro')).toEqual([]);
  });
});

describe('naCarteira', () => {
  it('só vale quando há valor na carteira maior que zero', () => {
    expect(naCarteira(venda({ valorCarteira: 30 }))).toBe(true);
    expect(naCarteira(venda({ valorCarteira: 0 }))).toBe(false);
    expect(naCarteira(venda({ valorCarteira: null }))).toBe(false);
    expect(naCarteira(venda())).toBe(false);
  });
});

describe('ItensDaCompra', () => {
  it('mostra quantidade e nome de cada item', () => {
    render(<ItensDaCompra venda={venda({ itens: [item(), item({ id: 'i2', nomeProduto: 'Colar', quantidade: 1 })] })} />);
    expect(screen.getByText('2× Brinco')).toBeTruthy();
    expect(screen.getByText('1× Colar')).toBeTruthy();
  });

  it('brinde leva (brinde) e item cancelado fica riscado com "cancelado"', () => {
    const { container } = render(<ItensDaCompra venda={venda({ itens: [
      item({ id: 'b', nomeProduto: 'Pulseira', bonificacao: true }),
      item({ id: 'c', nomeProduto: 'Anel', cancelado: true }),
    ] })} />);
    expect(screen.getByText('2× Pulseira (brinde)')).toBeTruthy();
    expect(screen.getByText('2× Anel — cancelado')).toBeTruthy();
    const linhas = container.querySelectorAll('.cli-hist-item');
    expect(linhas[0].classList.contains('cancelado')).toBe(false);
    expect(linhas[1].classList.contains('cancelado')).toBe(true);
  });

  it('item sem id usa a posição como chave e compra sem itens mostra traço', () => {
    const semId = { ...item(), id: undefined } as ItemVenda;
    const { container, rerender } = render(<ItensDaCompra venda={venda({ itens: [semId] })} />);
    expect(container.querySelectorAll('.cli-hist-item')).toHaveLength(1);
    rerender(<ItensDaCompra venda={venda({ itens: [] })} />);
    expect(screen.getByText('—')).toBeTruthy();
  });
});

describe('HistoricoCompras', () => {
  const comCarteira = venda({ id: 'v2', valorCarteira: 35.5, criadaEm: '2026-12-02T12:00:00Z', formaPagamento: 'carteira' });
  const aVista = venda({ id: 'v1', formaPagamento: 'dinheiro', criadaEm: '2026-12-01T12:00:00Z' });

  it('loja com caixa: coluna Carteira com o valor e linha vermelha só na compra fiada', () => {
    const { container } = render(<HistoricoCompras vendas={[aVista, comCarteira]} clienteId="c1" mostrarCarteira />);
    const tabela = container.querySelector('table') as HTMLElement;
    expect(within(tabela).getByText('Carteira')).toBeTruthy();
    const linhas = tabela.querySelectorAll('tbody tr');
    expect(linhas).toHaveLength(2);
    expect(linhas[0].classList.contains('cli-hist-carteira')).toBe(true);    // mais recente = a fiada
    expect(linhas[0].textContent).toContain('35,50');
    expect(linhas[1].classList.contains('cli-hist-carteira')).toBe(false);
    expect(linhas[1].textContent).toContain('—');
  });

  it('sem módulo de caixa a coluna Carteira não existe', () => {
    const { container } = render(<HistoricoCompras vendas={[comCarteira]} clienteId="c1" mostrarCarteira={false} />);
    expect(within(container.querySelector('table') as HTMLElement).queryByText('Carteira')).toBeNull();
    expect(screen.queryByText(/Na carteira/)).toBeNull();
  });

  it('no celular o cartão da compra fiada fica vermelho e mostra "Na carteira"', () => {
    const { container } = render(<HistoricoCompras vendas={[aVista, comCarteira]} clienteId="c1" mostrarCarteira />);
    const cartoes = container.querySelectorAll('.cli-hist-mobile .cli-hist-card');
    expect(cartoes).toHaveLength(2);
    expect(cartoes[0].classList.contains('cli-hist-carteira')).toBe(true);
    expect(cartoes[0].textContent).toContain('Na carteira');
    expect(cartoes[0].textContent).toContain('35,50');
    expect(cartoes[1].classList.contains('cli-hist-carteira')).toBe(false);
    expect(cartoes[1].textContent).not.toContain('Na carteira');
  });

  it('mostra forma de pagamento, itens e total de cada compra', () => {
    const { container } = render(<HistoricoCompras vendas={[aVista]} clienteId="c1" mostrarCarteira />);
    const linha = container.querySelector('table tbody tr') as HTMLElement;
    expect(linha.textContent).toContain('dinheiro');
    expect(linha.textContent).toContain('2× Brinco');
    expect(linha.textContent).toContain('20,00');
    expect(linha.querySelector('.badge-green')).toBeTruthy();
  });

  it('cores do selo de pagamento: pix azul e demais formas padrão', () => {
    const { container } = render(<HistoricoCompras vendas={[venda({ formaPagamento: 'pix' }), venda({ id: 'x', formaPagamento: 'credito' })]} clienteId="c1" mostrarCarteira />);
    const selos = container.querySelectorAll('table tbody .badge');
    expect(Array.from(selos).some(s => s.classList.contains('badge-blue'))).toBe(true);
    expect(Array.from(selos).some(s => s.classList.contains('badge-accent'))).toBe(true);
  });
});
