import { describe, expect, it } from 'vitest';
import { corDaMovimentacao, erroDaTransferencia, juntarPaginas, mesDeReferencia, mesmoPeriodo, rotuloDaMovimentacao, tituloDaMovimentacao, urlDeMovimentacoes, type MovimentacaoConta } from './movimentacoesConta';

const mov = (id: string, over: Partial<MovimentacaoConta> = {}): MovimentacaoConta => ({ id, data: '2026-12-20T12:00:00Z', tipo: 'entrada', valor: 10, descricao: null, transferencia: false, ...over });

describe('rotuloDaMovimentacao', () => {
  it('transferência vence o tipo', () => {
    expect(rotuloDaMovimentacao({ tipo: 'saida', transferencia: true })).toBe('Transferência');
    expect(rotuloDaMovimentacao({ tipo: 'entrada', transferencia: true })).toBe('Transferência');
  });
  it('entrada, saída e ajuste', () => {
    expect(rotuloDaMovimentacao({ tipo: 'entrada', transferencia: false })).toBe('Entrada');
    expect(rotuloDaMovimentacao({ tipo: 'saida', transferencia: false })).toBe('Saída');
    expect(rotuloDaMovimentacao({ tipo: 'ajuste', transferencia: false })).toBe('Ajuste de saldo');
  });
});

describe('tituloDaMovimentacao', () => {
  it('sem descrição é só o tipo', () => {
    expect(tituloDaMovimentacao({ tipo: 'entrada', transferencia: false, descricao: null })).toBe('Entrada');
    expect(tituloDaMovimentacao({ tipo: 'entrada', transferencia: false, descricao: '   ' })).toBe('Entrada');
  });
  it('junta o tipo com a descrição', () => {
    expect(tituloDaMovimentacao({ tipo: 'entrada', transferencia: false, descricao: 'Depósito em dinheiro' })).toBe('Entrada · Depósito em dinheiro');
  });
  it('não repete o tipo quando a descrição já começa com ele', () => {
    expect(tituloDaMovimentacao({ tipo: 'saida', transferencia: true, descricao: 'Transferência para Nubank' })).toBe('Transferência para Nubank');
    expect(tituloDaMovimentacao({ tipo: 'ajuste', transferencia: false, descricao: 'ajuste de saldo' })).toBe('ajuste de saldo');
  });
});

describe('contas pagas no extrato da conta (origem do servidor)', () => {
  it('despesa paga vira "Pagamento", receita recebida vira "Recebimento"', () => {
    expect(rotuloDaMovimentacao({ tipo: 'saida', transferencia: false, origem: 'lancamento' })).toBe('Pagamento');
    expect(rotuloDaMovimentacao({ tipo: 'entrada', transferencia: false, origem: 'lancamento' })).toBe('Recebimento');
  });
  it('título junta o rótulo com o nome da conta paga', () => {
    expect(tituloDaMovimentacao({ tipo: 'saida', transferencia: false, origem: 'lancamento', descricao: 'Aluguel' })).toBe('Pagamento · Aluguel');
    expect(tituloDaMovimentacao({ tipo: 'entrada', transferencia: false, origem: 'lancamento', descricao: 'Venda' })).toBe('Recebimento · Venda');
    expect(tituloDaMovimentacao({ tipo: 'saida', transferencia: false, origem: 'lancamento', descricao: 'Juros - Fatura Stilo A' })).toBe('Pagamento · Juros - Fatura Stilo A');
  });
  it('fatura paga mostra só o nome que o servidor manda ("Fatura Nubank", "Pagamento antecipado - Fatura Nubank")', () => {
    expect(tituloDaMovimentacao({ tipo: 'saida', transferencia: false, origem: 'fatura', descricao: 'Fatura Nubank' })).toBe('Fatura Nubank');
    expect(tituloDaMovimentacao({ tipo: 'saida', transferencia: false, origem: 'fatura', descricao: 'Pagamento antecipado - Fatura Nubank' })).toBe('Pagamento antecipado - Fatura Nubank');
    expect(tituloDaMovimentacao({ tipo: 'saida', transferencia: false, origem: 'fatura', descricao: null })).toBe('Fatura');
    expect(rotuloDaMovimentacao({ tipo: 'saida', transferencia: false, origem: 'fatura' })).toBe('Fatura');
  });
  it('sem origem (servidor antigo) ou de ajuste continua como antes', () => {
    expect(rotuloDaMovimentacao({ tipo: 'saida', transferencia: false })).toBe('Saída');
    expect(rotuloDaMovimentacao({ tipo: 'saida', transferencia: false, origem: 'ajuste' })).toBe('Saída');
    expect(rotuloDaMovimentacao({ tipo: 'entrada', transferencia: true, origem: 'ajuste' })).toBe('Transferência');
  });
});

describe('corDaMovimentacao', () => {
  it('verde, vermelho e neutro', () => {
    expect(corDaMovimentacao(5)).toBe('var(--green)');
    expect(corDaMovimentacao(-5)).toBe('var(--red)');
    expect(corDaMovimentacao(0)).toBe('var(--text-1)');
  });
});

describe('juntarPaginas', () => {
  it('acrescenta só o que é novo', () => {
    const r = juntarPaginas([mov('a'), mov('b')], [mov('b'), mov('c')]);
    expect(r.map(m => m.id)).toEqual(['a', 'b', 'c']);
  });
  it('lista vazia recebe tudo', () => {
    expect(juntarPaginas([], [mov('a')])).toHaveLength(1);
  });
});

describe('erroDaTransferencia', () => {
  const ok = { contaOrigemId: 'a', contaDestinoId: 'b', valor: '10', data: '2026-12-20' };
  const hoje = '2026-12-28';
  it('formulário certo não tem erro', () => {
    expect(erroDaTransferencia(ok, hoje, true)).toBeNull();
  });
  it('faltam contas, contas iguais e valor inválido', () => {
    expect(erroDaTransferencia({ ...ok, contaOrigemId: '' }, hoje, true)).toBe('Escolha as duas contas.');
    expect(erroDaTransferencia({ ...ok, contaDestinoId: '' }, hoje, true)).toBe('Escolha as duas contas.');
    expect(erroDaTransferencia({ ...ok, contaDestinoId: 'a' }, hoje, true)).toBe('Escolha contas diferentes.');
    expect(erroDaTransferencia({ ...ok, valor: '' }, hoje, true)).toBe('Informe um valor válido.');
    expect(erroDaTransferencia({ ...ok, valor: '0' }, hoje, true)).toBe('Informe um valor válido.');
  });
  it('a data só é exigida quando vai registrar', () => {
    expect(erroDaTransferencia({ ...ok, data: '' }, hoje, true)).toBe('Informe a data da transferência.');
    expect(erroDaTransferencia({ ...ok, data: '' }, hoje, false)).toBeNull();
    expect(erroDaTransferencia({ ...ok, data: '2027-01-01' }, hoje, true)).toBe('A data da transferência não pode ser no futuro.');
    expect(erroDaTransferencia({ ...ok, data: '2027-01-01' }, hoje, false)).toBeNull();
  });
  it('hoje é aceito', () => {
    expect(erroDaTransferencia({ ...ok, data: hoje }, hoje, true)).toBeNull();
  });
});

describe('mesDeReferencia', () => {
  it('é o mês de hoje (mês 0-11)', () => {
    expect(mesDeReferencia(new Date(2026, 11, 28))).toEqual({ mes: 11, ano: 2026 });
    expect(mesDeReferencia(new Date(2027, 0, 1))).toEqual({ mes: 0, ano: 2027 });
  });
  it('sem argumento usa a data atual', () => {
    const agora = new Date();
    expect(mesDeReferencia()).toEqual({ mes: agora.getMonth(), ano: agora.getFullYear() });
  });
});

describe('mesmoPeriodo', () => {
  it('compara mês e ano', () => {
    expect(mesmoPeriodo({ mes: 5, ano: 2026 }, { mes: 5, ano: 2026 })).toBe(true);
    expect(mesmoPeriodo({ mes: 5, ano: 2026 }, { mes: 6, ano: 2026 })).toBe(false);
    expect(mesmoPeriodo({ mes: 5, ano: 2026 }, { mes: 5, ano: 2025 })).toBe(false);
  });
  it('"todos" (null) só é igual a "todos"', () => {
    expect(mesmoPeriodo(null, null)).toBe(true);
    expect(mesmoPeriodo(null, { mes: 0, ano: 2026 })).toBe(false);
    expect(mesmoPeriodo({ mes: 0, ano: 2026 }, null)).toBe(false);
  });
});

describe('urlDeMovimentacoes', () => {
  it('com período manda ano e mês de 1 a 12', () => {
    expect(urlDeMovimentacoes('c1', { mes: 11, ano: 2026 }, 2, 30)).toBe('/api/financeiro/contas/c1/movimentacoes?pagina=2&porPagina=30&ano=2026&mes=12');
    expect(urlDeMovimentacoes('c1', { mes: 0, ano: 2027 }, 1, 30)).toContain('&ano=2027&mes=1');
  });
  it('sem período não manda filtro', () => {
    expect(urlDeMovimentacoes('c1', null, 1, 30)).toBe('/api/financeiro/contas/c1/movimentacoes?pagina=1&porPagina=30');
  });
});
