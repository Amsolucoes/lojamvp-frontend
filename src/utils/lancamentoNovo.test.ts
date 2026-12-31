import { describe, expect, it } from 'vitest';
import { categoriasDoTipo, erroDoLancamento, formVazio, montarEnvio, type FormLancamento } from './lancamentoNovo';

const HOJE = '2026-12-29';
const ok = (o: Partial<FormLancamento> = {}): FormLancamento => ({ ...formVazio('pagar', 'c1', HOJE), valor: 50, descricao: ' Luz ', categoriaId: 'k1', ...o });

describe('formVazio', () => {
  it('começa hoje, única, já aconteceu, com o dia de hoje como dia da fixa', () => {
    expect(formVazio('receber', 'c1', HOJE)).toMatchObject({ tipo: 'receber', data: HOJE, repeticao: 'unica', jaPago: true, tags: [], avisar: true, diaVencimento: 29, totalParcelas: 2, contaBancariaId: 'c1' });
  });
});

describe('erroDoLancamento', () => {
  it('conta válida não tem erro', () => { expect(erroDoLancamento(ok(), HOJE)).toBeNull(); });
  it('pede o que falta, na ordem da tela', () => {
    expect(erroDoLancamento(ok({ valor: 0 }), HOJE)).toBe('Informe o valor.');
    expect(erroDoLancamento(ok({ descricao: '  ' }), HOJE)).toBe('Escreva uma descrição.');
    expect(erroDoLancamento(ok({ categoriaId: '' }), HOJE)).toBe('Escolha a categoria.');
    expect(erroDoLancamento(ok({ contaBancariaId: '' }), HOJE)).toBe('Escolha a conta.');
    expect(erroDoLancamento(ok({ data: '' }), HOJE)).toBe('Informe a data.');
  });
  it('receita não exige categoria', () => {
    expect(erroDoLancamento(ok({ tipo: 'receber', categoriaId: '' }), HOJE)).toBeNull();
  });
  it('parcelada: de 2 a 120 parcelas', () => {
    expect(erroDoLancamento(ok({ repeticao: 'parcelada', totalParcelas: 1 }), HOJE)).toMatch(/parcelas/);
    expect(erroDoLancamento(ok({ repeticao: 'parcelada', totalParcelas: 121 }), HOJE)).toMatch(/parcelas/);
    expect(erroDoLancamento(ok({ repeticao: 'parcelada', totalParcelas: 12 }), HOJE)).toBeNull();
  });
  it('fixa: dia de 1 a 31 e não precisa de data', () => {
    expect(erroDoLancamento(ok({ repeticao: 'fixa', diaVencimento: 0 }), HOJE)).toMatch(/dia/);
    expect(erroDoLancamento(ok({ repeticao: 'fixa', diaVencimento: 32 }), HOJE)).toMatch(/dia/);
    expect(erroDoLancamento(ok({ repeticao: 'fixa', diaVencimento: 10, data: '' }), HOJE)).toBeNull();
  });
  it('conta única de data futura não pode já estar paga', () => {
    expect(erroDoLancamento(ok({ jaPago: true, data: '2026-12-30' }), HOJE)).toMatch(/futura/);
    expect(erroDoLancamento(ok({ jaPago: true, data: HOJE }), HOJE)).toBeNull();
  });
});

describe('montarEnvio', () => {
  it('única vai para avulso', () => {
    expect(montarEnvio(ok({ observacao: ' x ', jaPago: false, tags: ['casa'] }))).toEqual({
      url: '/api/financeiro/lancamentos/avulso',
      corpo: { contaBancariaId: 'c1', tipo: 'pagar', descricao: 'Luz', categoriaId: 'k1', observacao: 'x', jaPago: false, formaPagamento: null, avisar: true, tags: ['casa'], valor: 50, vencimento: HOJE },
    });
  });
  it('parcelada manda o valor de cada parcela e a primeira data', () => {
    const e = montarEnvio(ok({ repeticao: 'parcelada', totalParcelas: 6, data: '2027-01-10' }));
    expect(e.url).toBe('/api/financeiro/lancamentos/parcelado');
    expect(e.corpo).toMatchObject({ valorParcela: 50, totalParcelas: 6, dataFim: null, primeiroVencimento: '2027-01-10' });
  });
  it('fixa manda o dia e o início', () => {
    const e = montarEnvio(ok({ repeticao: 'fixa', diaVencimento: 5, data: '' }));
    expect(e.url).toBe('/api/financeiro/fixos');
    expect(e.corpo).toMatchObject({ valor: 50, diaVencimento: 5, dataInicio: null });
  });
  it('conta que já aconteceu não manda aviso por e-mail; desmarcado também não', () => {
    expect(montarEnvio(ok({ jaPago: true })).corpo.avisar).toBe(false);
    expect(montarEnvio(ok({ jaPago: false, avisar: false })).corpo.avisar).toBe(false);
  });
  it('forma de pagamento só vai quando já nasce paga; sem categoria vai null', () => {
    expect(montarEnvio(ok({ jaPago: true, formaPagamento: 'pix' })).corpo.formaPagamento).toBe('pix');
    expect(montarEnvio(ok({ jaPago: false, formaPagamento: 'pix' })).corpo.formaPagamento).toBeNull();
    expect(montarEnvio(ok({ tipo: 'receber', categoriaId: '' })).corpo.categoriaId).toBeNull();
  });
});

describe('categoriasDoTipo', () => {
  it('inclui as que servem para os dois', () => {
    const cats = [{ tipo: 'pagar' }, { tipo: 'receber' }, { tipo: 'ambos' }];
    expect(categoriasDoTipo(cats, 'pagar')).toHaveLength(2);
    expect(categoriasDoTipo(cats, 'receber').map(c => c.tipo)).toEqual(['receber', 'ambos']);
  });
});

describe('datas passada, de hoje e futura (regra pura)', () => {
  it.each([
    ['ontem', '2026-12-28', true, null], ['hoje', HOJE, true, null], ['amanhã', '2026-12-30', true, 'Uma conta com data futura ainda não pode estar paga.'],
    ['ontem', '2026-12-28', false, null], ['hoje', HOJE, false, null], ['amanhã', '2026-12-30', false, null], ['mês que vem', '2027-01-15', false, null], ['mês que vem', '2027-01-15', true, 'Uma conta com data futura ainda não pode estar paga.'],
  ] as const)('única com data de %s, já paga=%s', (_n, data, jaPago, esperado) => {
    expect(erroDoLancamento(ok({ jaPago, data }), HOJE)).toBe(esperado);
  });
  it('parcelada e fixa já pagas com data futura não são barradas (só a 1ª parcela/ocorrência vale)', () => {
    expect(erroDoLancamento(ok({ jaPago: true, repeticao: 'parcelada', totalParcelas: 3, data: '2026-12-30' }), HOJE)).toBeNull();
    expect(erroDoLancamento(ok({ jaPago: true, repeticao: 'fixa', diaVencimento: 5, data: '' }), HOJE)).toBeNull();
  });
  it('o vencimento enviado é sempre a data informada, qualquer que seja', () => {
    for (const data of ['2026-12-28', HOJE, '2026-12-30']) expect(montarEnvio(ok({ jaPago: false, data })).corpo.vencimento).toBe(data);
  });
});
