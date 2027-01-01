import { describe, expect, it } from 'vitest';
import {
  compraEditavel, compraTemSerie, erroDaCompra, erroDaEdicaoCompra, erroDoCartao, formCartaoVazio, formCompraVazio, formDaCompra, formDoCartao,
  montarCartao, montarCompra, montarEdicaoCompra, rotulosEscopoCompra, urlExcluirCompra, type FormCompra,
} from './comprasCartaoNovo';
import type { CartaoNovo, LinhaFatura } from './cartoesNovo';

const HOJE = '2026-12-29';
const ok = (o: Partial<FormCompra> = {}): FormCompra => ({ ...formCompraVazio(HOJE), valor: 80, descricao: ' Mercado ', categoriaId: 'k1', ...o });
const linha = (o: Partial<LinhaFatura> = {}): LinhaFatura => ({
  id: 'i1', descricao: 'TV (2/10)', valor: 300, data: '2026-12-03', parcela: '2/10', categoria: 'Casa', observacao: null, juros: false,
  categoriaId: 'k1', modo: 'parcelada', financiamento: false, ...o,
});

describe('compra nova', () => {
  it('começa única, hoje', () => { expect(formCompraVazio(HOJE)).toMatchObject({ modo: 'avulsa', data: HOJE, valor: 0, totalParcelas: 2 }); });
  it('valida', () => {
    expect(erroDaCompra(ok())).toBeNull();
    expect(erroDaCompra(ok({ valor: 0 }))).toBe('Informe o valor.');
    expect(erroDaCompra(ok({ descricao: ' ' }))).toBe('Escreva uma descrição.');
    expect(erroDaCompra(ok({ categoriaId: '' }))).toBe('Escolha a categoria.');
    expect(erroDaCompra(ok({ data: '' }))).toBe('Informe a data da compra.');
    expect(erroDaCompra(ok({ modo: 'parcelada', totalParcelas: 1 }))).toMatch(/parcelas/);
    expect(erroDaCompra(ok({ modo: 'parcelada', totalParcelas: 61 }))).toMatch(/parcelas/);
    expect(erroDaCompra(ok({ modo: 'parcelada', totalParcelas: 10 }))).toBeNull();
  });
  it('monta o envio de cada modo', () => {
    expect(montarCompra('c1', ok({ observacao: ' x ', tags: ['casa'] }))).toEqual({ url: '/api/financeiro/cartoes/c1/lancamentos', corpo: { descricao: 'Mercado', categoriaId: 'k1', observacao: 'x', tags: ['casa'], valor: 80, dataCompra: HOJE } });
    const p = montarCompra('c1', ok({ modo: 'parcelada', totalParcelas: 6 }));
    expect(p.url).toBe('/api/financeiro/cartoes/c1/lancamentos/parcelado');
    expect(p.corpo).toMatchObject({ valorParcela: 80, totalParcelas: 6, dataCompra: HOJE, observacao: null });
    const f = montarCompra('c1', ok({ modo: 'fixa', data: '2026-12-05' }));
    expect(f.url).toBe('/api/financeiro/cartoes/c1/fixos');
    expect(f.corpo).toMatchObject({ valor: 80, diaCompra: 5 });
    expect(montarCompra('c1', ok({ modo: 'fixa', data: 'x' })).corpo.diaCompra).toBe(1);
  });
});

describe('editar e excluir compra', () => {
  it('só compras de verdade', () => {
    expect(compraEditavel(linha())).toBe(true);
    expect(compraEditavel(linha({ juros: true }))).toBe(false);
    expect(compraEditavel(linha({ financiamento: true }))).toBe(false);
  });
  it('série e rótulos por modo', () => {
    expect(compraTemSerie(linha())).toBe(true);
    expect(compraTemSerie(linha({ modo: 'fixa' }))).toBe(true);
    expect(compraTemSerie(linha({ modo: 'avulsa' }))).toBe(false);
    expect(rotulosEscopoCompra('fixa')).toEqual({ unica: 'Só este mês', todas: 'Este e os próximos' });
    expect(rotulosEscopoCompra('parcelada')).toEqual({ unica: 'Só esta', todas: 'Todas as parcelas' });
  });
  it('o formulário tira o "(2/10)" da descrição', () => {
    expect(formDaCompra(linha())).toEqual({ valor: 300, descricao: 'TV', categoriaId: 'k1', data: '2026-12-03', observacao: '', tags: [] });
    expect(formDaCompra(linha({ categoriaId: null, observacao: 'x', descricao: 'Pão' }))).toMatchObject({ categoriaId: '', observacao: 'x', descricao: 'Pão' });
  });
  it('valida a edição', () => {
    const f = formDaCompra(linha());
    expect(erroDaEdicaoCompra(f)).toBeNull();
    expect(erroDaEdicaoCompra({ ...f, valor: 0 })).toBe('Informe o valor.');
    expect(erroDaEdicaoCompra({ ...f, descricao: '' })).toBe('Escreva uma descrição.');
    expect(erroDaEdicaoCompra({ ...f, categoriaId: '' })).toBe('Escolha a categoria.');
    expect(erroDaEdicaoCompra({ ...f, data: '' })).toBe('Informe a data da compra.');
  });
  it('endereços e corpo', () => {
    expect(montarEdicaoCompra('i1', { valor: 10, descricao: ' A ', categoriaId: 'k', data: HOJE, observacao: ' ', tags: ['obra'] }, 'todas')).toEqual({
      url: '/api/financeiro/cartoes/lancamentos/i1?modo=todas', corpo: { descricao: 'A', valor: 10, dataCompra: HOJE, categoriaId: 'k', observacao: null, tags: ['obra'] },
    });
    expect(urlExcluirCompra('i1', 'unica')).toBe('/api/financeiro/cartoes/lancamentos/i1?modo=unica');
  });
});

describe('cartão', () => {
  const cartao: CartaoNovo = { id: 'c1', nome: 'Nubank', limite: 5000, diaFechamento: 5, diaVencimento: 12, contaBancariaId: 'a', ativo: true, bandeira: 'visa', taxaJurosMensal: 12.5 };
  it('formulários', () => {
    expect(formCartaoVazio('a')).toEqual({ nome: '', limite: 0, diaFechamento: 10, diaVencimento: 15, contaBancariaId: 'a', taxaJurosMensal: 0, bandeira: '', cor: '' });
    expect(formDoCartao(cartao)).toEqual({ nome: 'Nubank', limite: 5000, diaFechamento: 5, diaVencimento: 12, contaBancariaId: 'a', taxaJurosMensal: 12.5, bandeira: 'visa', cor: '' });
    expect(formDoCartao({ ...cartao, bandeira: null, taxaJurosMensal: undefined })).toMatchObject({ bandeira: '', taxaJurosMensal: 0, cor: '' });
    expect(formDoCartao({ ...cartao, cor: '#112233' }).cor).toBe('#112233');
    expect(formDoCartao({ ...cartao, cor: null }).cor).toBe('');
  });
  it('valida', () => {
    const f = formDoCartao(cartao);
    expect(erroDoCartao(f)).toBeNull();
    expect(erroDoCartao({ ...f, nome: ' ' })).toMatch(/nome/);
    expect(erroDoCartao({ ...f, contaBancariaId: '' })).toMatch(/conta/);
    expect(erroDoCartao({ ...f, diaFechamento: 0 })).toMatch(/fechamento/);
    expect(erroDoCartao({ ...f, diaVencimento: 32 })).toMatch(/vencimento/);
    expect(erroDoCartao({ ...f, limite: -1 })).toMatch(/limite/);
    expect(erroDoCartao({ ...f, taxaJurosMensal: -1 })).toMatch(/juros/);
    expect(erroDoCartao({ ...f, cor: '#123456' })).toBeNull();
    expect(erroDoCartao({ ...f, cor: 'azul' })).toMatch(/cor/i);
  });
  it('monta o envio', () => {
    expect(montarCartao({ ...formDoCartao(cartao), nome: ' Roxo ', bandeira: '' })).toEqual({
      nome: 'Roxo', limite: 5000, diaFechamento: 5, diaVencimento: 12, contaBancariaId: 'a', taxaJurosMensal: 12.5, bandeira: null, cor: null,
    });
    expect(montarCartao({ ...formDoCartao(cartao), cor: '#AA00ff' }).cor).toBe('#aa00ff');
  });
});
