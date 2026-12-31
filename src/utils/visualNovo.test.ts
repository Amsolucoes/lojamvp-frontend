import { describe, expect, it } from 'vitest';
import { classeDoIcone, corDoBanco, corDoTexto, COR_PADRAO_CARTAO, escurecer, fundoDoCartao, marcasDoMovimento, textoDaSituacao } from './visualNovo';
import type { Movimento } from './movimentosNovo';

const HOJE = '2026-12-15';
const mov = (o: Partial<Movimento> = {}): Movimento => ({
  id: 'x', tipo: 'despesa', descricao: 'Luz', observacao: null, categoria: null, valor: 100, data: '2026-12-10', pago: false, parcela: null,
  origem: 'avulso', idOriginal: '1', modo: 'avulsa', contaBancariaId: null, categoriaId: null, formaPagamento: null, ...o,
});

describe('cores', () => {
  it('cor do banco, com padrão neutro', () => {
    expect(corDoBanco('nubank')).toBe('#8A05BE');
    expect(corDoBanco('nao-existe')).toBe(COR_PADRAO_CARTAO);
    expect(corDoBanco(null)).toBe(COR_PADRAO_CARTAO);
  });
  it('texto branco em cor escura e preto em cor clara', () => {
    expect(corDoTexto('#8A05BE')).toBe('#ffffff');
    expect(corDoTexto('#FCE300')).toBe('#111111');
    expect(corDoTexto('#fff')).toBe('#111111');
    expect(corDoTexto('#000')).toBe('#ffffff');
  });
  it('escurece e monta o degradê', () => {
    expect(escurecer('#ffffff', 0.5)).toBe('#808080');
    expect(escurecer('#000000', 0.5)).toBe('#000000');
    expect(fundoDoCartao('#8A05BE')).toMatch(/^linear-gradient\(135deg, #8A05BE, #[0-9a-f]{6}\)$/);
  });
});

describe('ícone e texto da situação', () => {
  it('ícone: atrasado, previsto, realizado verde ou vermelho', () => {
    expect(classeDoIcone(mov(), HOJE)).toBe('atr');
    expect(classeDoIcone(mov({ data: '2026-12-20' }), HOJE)).toBe('prev');
    expect(classeDoIcone(mov({ data: HOJE }), HOJE)).toBe('prev');
    expect(classeDoIcone(mov({ pago: true }), HOJE)).toBe('sai');
    expect(classeDoIcone(mov({ pago: true, tipo: 'receita' }), HOJE)).toBe('ent');
  });
  it('texto: atrasado no singular e plural, vence hoje, previsto e realizado', () => {
    expect(textoDaSituacao(mov({ data: '2026-12-14' }), HOJE)).toEqual({ texto: 'Atrasado 1 dia', tom: 'a' });
    expect(textoDaSituacao(mov(), HOJE)).toEqual({ texto: 'Atrasado 5 dias', tom: 'a' });
    expect(textoDaSituacao(mov({ data: HOJE }), HOJE)).toEqual({ texto: 'Vence hoje', tom: 'p' });
    expect(textoDaSituacao(mov({ data: '2026-12-20' }), HOJE)).toEqual({ texto: 'Previsto', tom: 'p' });
    expect(textoDaSituacao(mov({ pago: true }), HOJE)).toEqual({ texto: 'Realizado', tom: 'r' });
  });
  it('marcas: só a fixa (a parcela vira um selo "2/6" ao lado do nome)', () => {
    expect(marcasDoMovimento(mov())).toEqual([]);
    expect(marcasDoMovimento(mov({ modo: 'fixa' }))).toEqual(['🔁 Fixa']);
    expect(marcasDoMovimento(mov({ modo: 'parcelada', parcela: '2/6' }))).toEqual([]);
  });
});
