import { describe, expect, it } from 'vitest';
import { FORM_CATEGORIA_VAZIO, ICONES_CATEGORIA, ICONE_PADRAO, formDaCategoria, iconeDaCategoria, payloadDaCategoria } from './categoria';

describe('ícone padrão da categoria', () => {
  it('o padrão é o primeiro da lista, então o que o select mostra é o que é salvo', () => {
    expect(ICONES_CATEGORIA[0]).toBe(ICONE_PADRAO);
  });
  it('o formulário de nova categoria já começa com o ícone padrão', () => {
    expect(FORM_CATEGORIA_VAZIO.icone).toBe(ICONE_PADRAO);
  });
});

describe('iconeDaCategoria', () => {
  it('categoria sem ícone (antiga) mostra o padrão', () => {
    expect(iconeDaCategoria(null)).toBe(ICONE_PADRAO);
    expect(iconeDaCategoria(undefined)).toBe(ICONE_PADRAO);
    expect(iconeDaCategoria('  ')).toBe(ICONE_PADRAO);
  });
  it('categoria com ícone mantém o dela', () => {
    expect(iconeDaCategoria('🏠')).toBe('🏠');
  });
});

describe('formDaCategoria', () => {
  it('ao editar uma categoria sem ícone, o select já vem com o padrão', () => {
    expect(formDaCategoria({ nome: 'Luz', tipo: 'pagar', icone: null })).toEqual({ nome: 'Luz', tipo: 'pagar', icone: ICONE_PADRAO });
  });
});

describe('payloadDaCategoria', () => {
  it('nunca manda a categoria sem ícone', () => {
    expect(payloadDaCategoria({ nome: ' Marketing ', tipo: 'pagar', icone: '' })).toEqual({ nome: 'Marketing', tipo: 'pagar', icone: ICONE_PADRAO });
  });
  it('mantém o ícone escolhido', () => {
    expect(payloadDaCategoria({ nome: 'Casa', tipo: 'ambos', icone: '🏠' }).icone).toBe('🏠');
  });
});


import { ICONES_PRINCIPAIS, SUBTITULO_CATEGORIA } from './categoria';
describe('janela de categoria no celular', () => {
  it('16 ícones principais, sem repetir, e um subtítulo para cada tipo', () => {
    expect(ICONES_PRINCIPAIS).toHaveLength(16);
    expect(new Set(ICONES_PRINCIPAIS).size).toBe(16);
    expect(Object.keys(SUBTITULO_CATEGORIA).sort()).toEqual(['ambos', 'pagar', 'receber']);
  });
});
