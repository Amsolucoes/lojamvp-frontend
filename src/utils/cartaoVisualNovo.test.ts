import { describe, expect, it } from 'vitest';
import { CORES_DO_CARTAO, ehCorValida, agruparComprasPorDia, bancoDoCartao, chipDaFatura, dataDeFechamento, dataPorExtenso, resumoDasFaturas, rotuloDaBandeira, visualDoCartao } from './cartaoVisualNovo';

describe('bancoDoCartao', () => {
  it('acha o banco pelo nome do cartão', () => {
    expect(bancoDoCartao('Nubank')).toBe('nubank');
    expect(bancoDoCartao('Itaú Azul')).toBe('itau');
    expect(bancoDoCartao('Caixa Empresarial', 'santander')).toBe('caixa');
    expect(bancoDoCartao('BB Ourocard')).toBe('bb');
    expect(bancoDoCartao('Cartão C6 Black')).toBe('c6');
    expect(bancoDoCartao('Mercado Pago')).toBe('mercadopago');
    expect(bancoDoCartao('Banco do Brasil')).toBe('bb');
  });
  it('sem pista no nome usa o banco da conta; "outro" e vazio não contam', () => {
    expect(bancoDoCartao('Cartão da loja', 'santander')).toBe('santander');
    expect(bancoDoCartao('Cartão da loja', 'outro')).toBeNull();
    expect(bancoDoCartao('Cartão da loja')).toBeNull();
    expect(bancoDoCartao('Cartão da loja', null)).toBeNull();
  });
});

describe('visualDoCartao', () => {
  it('cor do banco do cartão, texto legível e fundo especial da Caixa', () => {
    const nu = visualDoCartao('Nubank');
    expect(nu.fundo).toContain('#8A05BE'); expect(nu.texto).toBe('#ffffff'); expect(nu.banco).toBe('nubank');
    const caixa = visualDoCartao('Caixa Empresarial', 'santander');
    expect(caixa.fundo).toContain('#f39200'); expect(caixa.texto).toBe('#ffffff');
    expect(visualDoCartao('Will').texto).toBe('#111111');
    expect(visualDoCartao('Cartão da loja').banco).toBeNull();
  });
  it('nome da bandeira em maiúsculas', () => {
    expect(rotuloDaBandeira('mastercard')).toBe('MASTERCARD');
    expect(rotuloDaBandeira('visa')).toBe('VISA');
    expect(rotuloDaBandeira(null)).toBe('');
  });
});

describe('visualDoCartao · cartões de loja/marca', () => {
  it('Vuon: azul escuro com texto branco', () => {
    const v = visualDoCartao('Vuon Card');
    expect(v.fundo).toContain('#0b2a6f'); expect(v.texto).toBe('#ffffff');
  });
  it('Atacadão: laranja com listra verde', () => {
    const v = visualDoCartao('Atacadão');
    expect(v.fundo).toContain('#f58220'); expect(v.fundo).toContain('#1b9a49'); expect(v.texto).toBe('#ffffff');
  });
  it('Stilo: preto', () => {
    const v = visualDoCartao('Stilo A');
    expect(v.fundo).toContain('#111111'); expect(v.texto).toBe('#ffffff');
  });
  it('acha a marca em qualquer parte do nome, com ou sem acento e maiúsculas', () => {
    expect(visualDoCartao('CARTAO ATACADAO PF').fundo).toContain('#1b9a49');
    expect(visualDoCartao('Meu vuon').fundo).toContain('#0b2a6f');
    expect(visualDoCartao('Carrefour').fundo).toContain('#004e9a');
  });
  it('a marca vence o banco da conta, mas nome de banco continua valendo sem marca', () => {
    expect(visualDoCartao('Stilo A', 'nubank').fundo).toContain('#111111');
    expect(visualDoCartao('Cartão da loja', 'nubank').fundo).toContain('#8A05BE');
  });
  it('não confunde pedaço de palavra (ex.: "estilo" não é Stilo)', () => {
    expect(visualDoCartao('Estilo livre').banco).toBeNull();
    expect(visualDoCartao('Estilo livre').fundo).not.toContain('#111111');
  });
  it('um cartão da marca ainda sabe o banco (para a logo)', () => {
    expect(visualDoCartao('Vuon Card', 'santander').banco).toBe('santander');
  });
});

describe('cor escolhida pelo usuário', () => {
  it('valida "#rrggbb"', () => {
    expect(ehCorValida('#1a2B3c')).toBe(true);
    ['', '#123', '123456', '#12345g', 'azul', '#1234567'].forEach(c => expect(ehCorValida(c)).toBe(false));
  });
  it('a cor escolhida vence a marca e o banco, com texto legível', () => {
    const escura = visualDoCartao('Stilo A', 'nubank', '#0b2a6f');
    expect(escura.fundo).toContain('#0b2a6f'); expect(escura.texto).toBe('#ffffff');
    expect(visualDoCartao('Nubank', null, '#ffe600').texto).toBe('#111111');
  });
  it('sem cor (ou cor inválida) fica automática', () => {
    expect(visualDoCartao('Stilo A', null, null).fundo).toContain('#111111');
    expect(visualDoCartao('Stilo A', null, '').fundo).toContain('#111111');
    expect(visualDoCartao('Stilo A', null, 'xyz').fundo).toContain('#111111');
  });
  it('mantém o banco para a logo mesmo com cor escolhida', () => {
    expect(visualDoCartao('Nubank', null, '#123456').banco).toBe('nubank');
  });
  it('a paleta só tem cores válidas e sem repetição', () => {
    expect(CORES_DO_CARTAO.every(c => ehCorValida(c.hex))).toBe(true);
    expect(new Set(CORES_DO_CARTAO.map(c => c.hex)).size).toBe(CORES_DO_CARTAO.length);
  });
});

describe('chipDaFatura', () => {
  const C = { diaFechamento: 5, diaVencimento: 12 };
  const f = (o = {}) => ({ total: 100, status: 'pendente', vencimento: '2026-12-12', ...o });
  it('sem compras, paga (com e sem data) e parcelada', () => {
    expect(chipDaFatura(f({ total: 0 }), C, 2026, 12, '2026-12-23')).toEqual({ texto: 'Sem compras', tom: 'neutro' });
    expect(chipDaFatura(f({ status: 'pago', pagoEm: '2026-12-12T10:00:00' }), C, 2026, 12, '2026-12-23')).toEqual({ texto: '✓ Paga em 12 dez', tom: 'ok' });
    expect(chipDaFatura(f({ status: 'pago' }), C, 2026, 12, '2026-12-23').texto).toBe('✓ Paga');
    expect(chipDaFatura(f({ status: 'financiada' }), C, 2026, 12, '2026-12-23').texto).toBe('Parcelada');
  });
  it('aberta: fecha em N dias / hoje', () => {
    expect(chipDaFatura(f(), C, 2026, 12, '2026-12-01')).toEqual({ texto: 'Aberta · fecha em 4 dias', tom: 'neutro' });
    expect(chipDaFatura(f(), C, 2026, 12, '2026-12-04').texto).toBe('Aberta · fecha em 1 dia');
    expect(chipDaFatura(f(), C, 2026, 12, '2026-12-05').texto).toBe('Aberta · fecha hoje');
  });
  it('fechada: vence em N dias, hoje ou vencida há N dias', () => {
    expect(chipDaFatura(f(), C, 2026, 12, '2026-12-09')).toEqual({ texto: 'Vence em 3 dias', tom: 'aviso' });
    expect(chipDaFatura(f(), C, 2026, 12, '2026-12-12')).toEqual({ texto: 'Vence hoje', tom: 'aviso' });
    expect(chipDaFatura(f(), C, 2026, 12, '2026-12-23')).toEqual({ texto: 'Vencida há 11 dias', tom: 'atraso' });
    expect(chipDaFatura(f(), C, 2026, 12, '2026-12-13').texto).toBe('Vencida há 1 dia');
  });
  it('parcial e sem vencimento', () => {
    expect(chipDaFatura(f({ status: 'parcial' }), C, 2026, 12, '2026-12-23').texto).toBe('Paga em parte · Vencida há 11 dias');
    expect(chipDaFatura(f({ status: 'parcial', vencimento: '' }), C, 2026, 12, '2026-12-23').texto).toBe('Paga em parte');
    expect(chipDaFatura(f({ vencimento: '' }), C, 2026, 12, '2026-12-23').texto).toBe('Fechada');
    expect(chipDaFatura(f({ status: 'parcial', vencimento: '2026-12-30' }), C, 2026, 12, '2026-12-23').texto).toBe('Paga em parte · Vence em 7 dias');
    expect(chipDaFatura(f({ status: 'parcial' }), C, 2026, 12, '2026-12-12').texto).toBe('Paga em parte · Vence hoje');
  });
  it('fechamento no mês anterior quando o cartão fecha depois de vencer', () => {
    expect(dataDeFechamento(2026, 12, 5, 12)).toBe('2026-12-05');
    expect(dataDeFechamento(2026, 12, 25, 5)).toBe('2026-11-25');
    expect(dataDeFechamento(2026, 1, 25, 5)).toBe('2025-12-25');
    expect(dataDeFechamento(2026, 12, 31, 40)).toBe('2026-12-28');
    expect(chipDaFatura(f({ vencimento: '2027-01-05' }), { diaFechamento: 25, diaVencimento: 5 }, 2027, 1, '2026-12-20').texto).toBe('Aberta · fecha em 5 dias');
  });
  it('data por extenso', () => { expect(dataPorExtenso('2026-12-02')).toBe('2 dez'); expect(dataPorExtenso('2026-13-02')).toBe('2'); });
});

describe('resumoDasFaturas e agrupamento', () => {
  it('soma o total e o que falta pagar, sem contar o que já foi pago', () => {
    expect(resumoDasFaturas([{ total: 433.2, status: 'pago' }, { total: 409.7, status: 'pendente' }, null, undefined])).toEqual({ total: 842.9, falta: 409.7 });
    expect(resumoDasFaturas([{ total: 100, status: 'parcial', restante: 40 }, { total: 50, status: 'pendente', restante: -5 }])).toEqual({ total: 150, falta: 40 });
    expect(resumoDasFaturas([])).toEqual({ total: 0, falta: 0 });
  });
  it('agrupa as compras por dia, do mais novo ao mais antigo, com o total do dia', () => {
    const g = agruparComprasPorDia([{ data: '2026-11-28', valor: 10 }, { data: '2026-12-02', valor: 5 }, { data: '2026-12-02', valor: 7 }]);
    expect(g.map(x => x.data)).toEqual(['2026-12-02', '2026-11-28']);
    expect(g[0]).toMatchObject({ total: 12 });
  });
});
