import { describe, expect, it } from 'vitest';
import { aplicarPorcento, aplicarTecla, avaliarExpressao, expressaoInicial, resultadoDaExpressao } from './calculadora';

const digitar = (teclas: string[], inicio = '') => teclas.reduce((e, t) => aplicarTecla(e, t), inicio);

describe('avaliarExpressao', () => {
  it('devolve null para expressão vazia ou só com operador', () => {
    expect(avaliarExpressao('')).toBeNull();
    expect(avaliarExpressao('+')).toBeNull();
  });
  it('lê números com vírgula', () => {
    expect(avaliarExpressao('12,5')).toBe(12.5);
    expect(avaliarExpressao('0,')).toBe(0);
  });
  it('soma e subtrai', () => {
    expect(avaliarExpressao('55+12,5')).toBe(67.5);
    expect(avaliarExpressao('100−30−20')).toBe(50);
  });
  it('multiplica e divide antes de somar (precedência)', () => {
    expect(avaliarExpressao('55+12,5×2')).toBe(80);
    expect(avaliarExpressao('10+20÷4')).toBe(15);
  });
  it('ignora a divisão por zero', () => {
    expect(avaliarExpressao('10÷0')).toBe(10);
  });
  it('descarta operador solto no fim e no começo', () => {
    expect(avaliarExpressao('50+')).toBe(50);
    expect(avaliarExpressao('×5+2')).toBe(7);
  });
  it('arredonda para centavos', () => {
    expect(avaliarExpressao('100÷3')).toBe(33.33);
  });
});

describe('aplicarPorcento', () => {
  it('transforma o único número em centésimos', () => {
    expect(aplicarPorcento('50')).toBe('0,5');
    expect(aplicarPorcento('')).toBe('');
  });
  it('em soma e subtração vira porcentagem do que veio antes', () => {
    expect(aplicarPorcento('200+10')).toBe('200+20');
    expect(aplicarPorcento('200−10')).toBe('200−20');
  });
  it('em multiplicação e divisão vira centésimos', () => {
    expect(aplicarPorcento('200×10')).toBe('200×0,1');
    expect(aplicarPorcento('200÷50')).toBe('200÷0,5');
  });
  it('não mexe quando o último operando está vazio', () => {
    expect(aplicarPorcento('200+')).toBe('200+0');
  });
});

describe('aplicarTecla', () => {
  it('digita números', () => {
    expect(digitar(['1', '2', '3'])).toBe('123');
  });
  it('troca o zero à esquerda', () => {
    expect(digitar(['0', '5'])).toBe('5');
  });
  it('00 só entra depois de um número diferente de zero', () => {
    expect(aplicarTecla('', '00')).toBe('');
    expect(aplicarTecla('0', '00')).toBe('0');
    expect(aplicarTecla('5', '00')).toBe('500');
  });
  it('vírgula: uma por número e começa com 0,', () => {
    expect(aplicarTecla('', ',')).toBe('0,');
    expect(aplicarTecla('12,5', ',')).toBe('12,5');
    expect(digitar(['1', ',', '5'])).toBe('1,5');
    expect(aplicarTecla('3+', ',')).toBe('3+0,');
  });
  it('limita a 4 casas decimais', () => {
    expect(digitar(['1', ',', '1', '2', '3', '4', '5'])).toBe('1,1234');
  });
  it('operadores: não começam a conta e trocam o último', () => {
    expect(aplicarTecla('', '+')).toBe('');
    expect(aplicarTecla('5', '+')).toBe('5+');
    expect(aplicarTecla('5+', '×')).toBe('5×');
  });
  it('C limpa e ⌫ apaga o último caractere', () => {
    expect(aplicarTecla('55+3', 'C')).toBe('');
    expect(aplicarTecla('55+3', '⌫')).toBe('55+');
  });
  it('% usa a regra da porcentagem', () => {
    expect(digitar(['2', '0', '0', '+', '1', '0', '%'])).toBe('200+20');
  });
  it('ignora tecla desconhecida', () => {
    expect(aplicarTecla('5', 'x')).toBe('5');
  });
});

describe('expressaoInicial e resultadoDaExpressao', () => {
  it('converte o valor existente em texto editável', () => {
    expect(expressaoInicial(55)).toBe('55');
    expect(expressaoInicial(55.5)).toBe('55,5');
    expect(expressaoInicial(0)).toBe('');
    expect(expressaoInicial(-3)).toBe('');
  });
  it('o resultado nunca é negativo nem nulo', () => {
    expect(resultadoDaExpressao('5−10')).toBe(0);
    expect(resultadoDaExpressao('')).toBe(0);
    expect(resultadoDaExpressao('55+12,5')).toBe(67.5);
  });
});
