import { describe, expect, it } from 'vitest';
import {
  adicionarItemDoKit, removerItemDoKit, trocarProdutoDoItem, trocarQuantidadeDoItem,
  descontoDoKit, estoqueDoKit, somaPrecosDoKit, validarItensDoKit } from './kit';

const estoques: Record<string, number> = { a: 10, b: 7, c: 100, zero: 0, neg: -3 };
const precos: Record<string, number> = { a: 10.5, b: 4, c: 2 };
const estoqueDe = (id: string) => estoques[id];
const precoDe = (id: string) => precos[id];

describe('estoqueDoKit', () => {
  it('é o menor número de kits que dá para montar, arredondando para baixo', () => {
    // a: 10/2=5, b: 7/3=2, c: 100/1=100 → 2
    expect(estoqueDoKit([{ produtoId: 'a', quantidade: 2 }, { produtoId: 'b', quantidade: 3 }, { produtoId: 'c', quantidade: 1 }], estoqueDe)).toBe(2);
  });

  it('soma as linhas repetidas do mesmo produto', () => {
    // a aparece 2 + 3 = 5 por kit → 10/5 = 2
    expect(estoqueDoKit([{ produtoId: 'a', quantidade: 2 }, { produtoId: 'c', quantidade: 1 }, { produtoId: 'a', quantidade: 3 }], estoqueDe)).toBe(2);
  });

  it('é zero quando falta um item, o estoque é negativo, a quantidade é zero ou o kit não tem itens', () => {
    expect(estoqueDoKit([{ produtoId: 'a', quantidade: 1 }, { produtoId: 'zero', quantidade: 1 }], estoqueDe)).toBe(0);
    expect(estoqueDoKit([{ produtoId: 'a', quantidade: 1 }, { produtoId: 'neg', quantidade: 1 }], estoqueDe)).toBe(0);
    expect(estoqueDoKit([{ produtoId: 'a', quantidade: 0 }, { produtoId: 'c', quantidade: 1 }], estoqueDe)).toBe(0);
    expect(estoqueDoKit([], estoqueDe)).toBe(0);
  });

  it('com estoque exato monta um kit', () => {
    expect(estoqueDoKit([{ produtoId: 'a', quantidade: 10 }, { produtoId: 'b', quantidade: 7 }], estoqueDe)).toBe(1);
    expect(estoqueDoKit([{ produtoId: 'a', quantidade: 11 }, { produtoId: 'b', quantidade: 1 }], estoqueDe)).toBe(0);
  });
});

describe('somaPrecosDoKit', () => {
  it('multiplica o preço pela quantidade de cada item', () => {
    expect(somaPrecosDoKit([{ produtoId: 'a', quantidade: 2 }, { produtoId: 'b', quantidade: 1 }], precoDe)).toBe(25);
  });

  it('ignora quantidade inválida e kit vazio vale zero', () => {
    expect(somaPrecosDoKit([{ produtoId: 'a', quantidade: Number.NaN }], precoDe)).toBe(0);
    expect(somaPrecosDoKit([], precoDe)).toBe(0);
  });
});

describe('validarItensDoKit', () => {
  const ok = [{ produtoId: 'a', quantidade: 1 }, { produtoId: 'b', quantidade: 2 }];

  it('aceita 2 ou mais itens com quantidade inteira positiva (e o mesmo produto repetido)', () => {
    expect(validarItensDoKit(ok)).toBeNull();
    expect(validarItensDoKit([{ produtoId: 'a', quantidade: 1 }, { produtoId: 'a', quantidade: 1 }])).toBeNull();
  });

  it('exige pelo menos 2 linhas', () => {
    expect(validarItensDoKit([])).toBe('O kit precisa ter pelo menos 2 itens.');
    expect(validarItensDoKit([{ produtoId: 'a', quantidade: 5 }])).toBe('O kit precisa ter pelo menos 2 itens.');
  });

  it('exige o produto escolhido em cada linha', () => {
    expect(validarItensDoKit([...ok, { produtoId: '', quantidade: 1 }])).toBe('Escolha o produto de cada item do kit.');
  });

  it.each([0, -1, 1.5, 0.5, Number.NaN])('recusa quantidade %s', quantidade => {
    expect(validarItensDoKit([ok[0], { produtoId: 'b', quantidade }]))
      .toBe('A quantidade de cada item do kit deve ser um número inteiro maior que zero.');
  });
});

describe('descontoDoKit', () => {
  it('calcula o valor e o percentual de desconto', () => {
    expect(descontoDoKit(80, 100)).toEqual({ valor: 20, percentual: 20 });
    expect(descontoDoKit(66.67, 100)).toEqual({ valor: 33.33, percentual: 33 });
  });

  it('devolve valor negativo quando o kit custa mais que os itens e zero quando é igual', () => {
    expect(descontoDoKit(120, 100)).toEqual({ valor: -20, percentual: -20 });
    expect(descontoDoKit(100, 100)).toEqual({ valor: 0, percentual: 0 });
  });

  it('devolve null quando não há como comparar', () => {
    expect(descontoDoKit(0, 100)).toBeNull();
    expect(descontoDoKit(80, 0)).toBeNull();
  });
});

describe('edição da lista de itens', () => {
  const lista = [{ produtoId: 'a', quantidade: 1 }, { produtoId: 'b', quantidade: 2 }];

  it('adiciona uma linha vazia com quantidade 1, sem alterar a lista original', () => {
    expect(adicionarItemDoKit(lista)).toEqual([...lista, { produtoId: '', quantidade: 1 }]);
    expect(lista).toHaveLength(2);
  });

  it('remove só a linha pedida', () => {
    expect(removerItemDoKit(lista, 0)).toEqual([{ produtoId: 'b', quantidade: 2 }]);
    expect(removerItemDoKit(lista, 1)).toEqual([{ produtoId: 'a', quantidade: 1 }]);
  });

  it('troca o produto só da linha pedida', () => {
    expect(trocarProdutoDoItem(lista, 1, 'c')).toEqual([{ produtoId: 'a', quantidade: 1 }, { produtoId: 'c', quantidade: 2 }]);
  });

  it('troca a quantidade só da linha pedida; campo vazio vira 0', () => {
    expect(trocarQuantidadeDoItem(lista, 0, '5')).toEqual([{ produtoId: 'a', quantidade: 5 }, { produtoId: 'b', quantidade: 2 }]);
    expect(trocarQuantidadeDoItem(lista, 0, '')).toEqual([{ produtoId: 'a', quantidade: 0 }, { produtoId: 'b', quantidade: 2 }]);
  });
});
