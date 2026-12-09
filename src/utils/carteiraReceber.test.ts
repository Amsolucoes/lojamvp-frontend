import { describe, expect, it } from 'vitest';
import {
  CompraEmAberto, alternarMarcada, fmtDataCarteira, fmtMoeda, hojeISO, marcadasEmAberto, montarPedidoRecebimento,
  somaEmAbertoMarcadas, validarRecebimento, valorSugerido,
} from './carteiraReceber';

const compras: CompraEmAberto[] = [
  { vendaId: 'a', data: '2026-11-01T12:00:00Z', valor: 100, emAberto: 100 },
  { vendaId: 'b', data: '2026-11-10T12:00:00Z', valor: 50, emAberto: 30.1 },
  { vendaId: 'c', data: '2026-11-20T12:00:00Z', valor: 70, emAberto: 70.2 },
];
const saldo = 200.3;

describe('formatação', () => {
  it('moeda em reais, data em UTC e hoje em AAAA-MM-DD', () => {
    expect(fmtMoeda(1234.5)).toContain('1.234,50');
    expect(fmtDataCarteira('2026-11-01T12:00:00Z')).toBe('01/11/2026');
    expect(hojeISO()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

describe('alternarMarcada', () => {
  it('marca e desmarca sem mexer na lista original', () => {
    const original = ['a'];
    expect(alternarMarcada(original, 'b')).toEqual(['a', 'b']);
    expect(alternarMarcada(['a', 'b'], 'a')).toEqual(['b']);
    expect(original).toEqual(['a']);
  });
});

describe('marcadasEmAberto e somaEmAbertoMarcadas', () => {
  it('considera só marcadas que existem, na ordem da lista', () => {
    expect(marcadasEmAberto(compras, ['c', 'a', 'x']).map(c => c.vendaId)).toEqual(['a', 'c']);
  });

  it('soma o que falta (não o valor da compra) e não erra em centavos', () => {
    expect(somaEmAbertoMarcadas(compras, ['b', 'c'])).toBe(100.3);   // 30,10 + 70,20
    expect(somaEmAbertoMarcadas(compras, [])).toBe(0);
  });
});

describe('valorSugerido', () => {
  it('sem marcadas sugere o saldo todo', () => {
    expect(valorSugerido(saldo, compras, [])).toBe(saldo);
  });
  it('com marcadas sugere a soma do que falta nelas', () => {
    expect(valorSugerido(saldo, compras, ['b', 'c'])).toBe(100.3);
  });
  it('marcada que não está em aberto é ignorada (volta ao saldo)', () => {
    expect(valorSugerido(saldo, compras, ['zzz'])).toBe(saldo);
  });
});

describe('validarRecebimento', () => {
  const base = { saldo, emAberto: compras };

  it('valor zero, negativo ou vazio é recusado', () => {
    expect(validarRecebimento({ ...base, valor: 0, marcadas: [] })).toBe('Informe um valor maior que zero.');
    expect(validarRecebimento({ ...base, valor: -5, marcadas: [] })).toBe('Informe um valor maior que zero.');
    expect(validarRecebimento({ ...base, valor: Number.NaN, marcadas: [] })).toBe('Informe um valor maior que zero.');
  });

  it('sem marcadas vale até o saldo (inclusive) e passa de 1 centavo é recusado', () => {
    expect(validarRecebimento({ ...base, valor: saldo, marcadas: [] })).toBeNull();
    expect(validarRecebimento({ ...base, valor: 0.01, marcadas: [] })).toBeNull();
    expect(validarRecebimento({ ...base, valor: 200.31, marcadas: [] })).toBe('Maior que o saldo devedor.');
  });

  it('com marcadas vale até a soma do que falta nelas (inclusive), podendo pagar só uma parte', () => {
    expect(validarRecebimento({ ...base, valor: 100.3, marcadas: ['b', 'c'] })).toBeNull();
    expect(validarRecebimento({ ...base, valor: 10, marcadas: ['b', 'c'] })).toBeNull();
  });

  it('com marcadas, passar do que falta nelas é recusado mesmo estando abaixo do saldo', () => {
    const msg = validarRecebimento({ ...base, valor: 100.31, marcadas: ['b', 'c'] });
    expect(msg).toContain('Maior que o que falta nas compras marcadas');
    expect(msg).toContain('100,30');
  });

  it('o limite do saldo vem antes do limite das marcadas', () => {
    expect(validarRecebimento({ ...base, valor: 999, marcadas: ['b'] })).toBe('Maior que o saldo devedor.');
  });
});

describe('montarPedidoRecebimento', () => {
  const dados = { valor: 100.3, forma: 'pix', data: '2026-12-09', obs: '  acerto ', contaId: '', emAberto: compras };

  it('com marcadas manda vendasIds só das que existem, na ordem da lista', () => {
    expect(montarPedidoRecebimento({ ...dados, marcadas: ['c', 'b', 'x'] })).toEqual({
      valor: 100.3, formaPagamento: 'pix', data: '2026-12-09', observacao: 'acerto', contaBancariaId: null, vendasIds: ['b', 'c'],
    });
  });

  it('sem marcadas não manda vendasIds (igual ao pedido de sempre)', () => {
    const pedido = montarPedidoRecebimento({ ...dados, marcadas: [], obs: '   ', contaId: 'conta-1' });
    expect(pedido).toEqual({ valor: 100.3, formaPagamento: 'pix', data: '2026-12-09', observacao: null, contaBancariaId: 'conta-1' });
    expect('vendasIds' in pedido).toBe(false);
  });

  it('marcadas que nenhuma está em aberto também não mandam vendasIds', () => {
    expect('vendasIds' in montarPedidoRecebimento({ ...dados, marcadas: ['zzz'] })).toBe(false);
  });
});
