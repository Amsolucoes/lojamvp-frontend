// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { imprimirMovimentos, montarHtmlMovimentos } from './relatorioMovimentos';
import type { Movimento } from './movimentosNovo';

const mov = (o: Partial<Movimento> = {}): Movimento => ({
  id: 'despesa-1', tipo: 'despesa', descricao: 'Luz', observacao: null, categoria: 'Casa', valor: 100, data: '2026-12-10', pago: false, parcela: null,
  origem: 'avulso', idOriginal: '1', modo: 'avulsa', contaBancariaId: null, categoriaId: null, formaPagamento: null, ...o,
});
const HOJE = '2026-12-15';
const base = { loja: 'Minha Loja', periodo: 'dezembro de 2026', filtros: [] as string[], hoje: HOJE };

describe('montarHtmlMovimentos', () => {
  it('traz título, loja, período e o resumo do que está na lista', () => {
    const html = montarHtmlMovimentos({ ...base, movimentos: [mov({ valor: 120 }), mov({ id: 'r', tipo: 'receita', valor: 500, pago: true, descricao: 'Venda' }), mov({ id: 'd', valor: 30, pago: true })] });
    expect(html).toContain('<h1>Movimentos</h1>');
    expect(html).toContain('Minha Loja · dezembro de 2026');
    expect(html).toMatch(/Entradas<\/span><strong class="entrada">R\$\s500,00/);
    expect(html).toMatch(/Saídas<\/span><strong class="saida">R\$\s150,00/);
    expect(html).toMatch(/Saldo<\/span><strong class="entrada">R\$\s350,00/);
    expect(html).toMatch(/A pagar<\/span><strong>R\$\s120,00/);
    expect(html).toMatch(/A receber<\/span><strong>R\$\s0,00/);
    expect(html).toContain('3 movimentos');
  });

  it('lista por data, com sinal, situação, parcela e observação', () => {
    const html = montarHtmlMovimentos({
      ...base, movimentos: [
        mov({ id: 'b', data: '2026-12-20', descricao: 'Internet', parcela: '2/6', observacao: 'fibra' }),
        mov({ id: 'a', data: '2026-12-01', descricao: 'Aluguel', pago: true }),
        mov({ id: 'c', data: '2026-12-15', descricao: 'Venda', tipo: 'receita', valor: 40 }),
        mov({ id: 'd', data: '2026-12-05', descricao: 'Mercado' }),
        mov({ id: 'e', data: '2026-12-25', descricao: 'Fatura', categoria: null, tipo: 'receita', pago: true }),
      ],
    });
    expect(html.indexOf('Aluguel')).toBeLessThan(html.indexOf('Mercado'));
    expect(html.indexOf('Mercado')).toBeLessThan(html.indexOf('Venda'));
    expect(html.indexOf('Venda')).toBeLessThan(html.indexOf('Internet'));
    expect(html).toContain('Internet (2/6)');
    expect(html).toContain('<small>fibra</small>');
    expect(html).toContain('Pago');
    expect(html).toContain('Atrasado 10d');
    expect(html).toContain('Vence hoje');
    expect(html).toContain('A vencer');
    expect(html).toContain('Recebido');
    expect(html).toMatch(/−R\$\s100,00/);
    expect(html).toMatch(/\+R\$\s40,00/);
    expect(html).toContain('<td>—</td>');
  });

  it('mostra os filtros e escapa texto vindo do usuário', () => {
    const html = montarHtmlMovimentos({ ...base, loja: '', filtros: ['Só despesas', 'Busca: "<b>"'], movimentos: [mov({ descricao: '<script>x</script>' })] });
    expect(html).toContain('Filtros: Só despesas · Busca: &quot;&lt;b&gt;&quot;');
    expect(html).toContain('&lt;script&gt;x&lt;/script&gt;');
    expect(html).not.toContain('<script>x');
    expect(html).toContain('<div class="sub">dezembro de 2026</div>');
  });

  it('no singular, sem filtros e saldo negativo em vermelho', () => {
    const html = montarHtmlMovimentos({ ...base, movimentos: [mov()] });
    expect(html).toContain('1 movimento ·');
    expect(html).not.toContain('Filtros:');
    expect(html).toMatch(/Saldo<\/span><strong class="saida">/);
  });
});

describe('imprimirMovimentos', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });
  it('abre o relatório numa nova aba no celular', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const doc = { open: vi.fn(), write: vi.fn(), close: vi.fn() };
    vi.spyOn(window, 'open').mockReturnValue({ document: doc } as unknown as Window);
    imprimirMovimentos({ ...base, movimentos: [mov()] });
    expect(doc.write).toHaveBeenCalledWith(expect.stringContaining('Movimentos'));
    expect(doc.write).toHaveBeenCalledWith(expect.stringContaining('Imprimir / Salvar PDF'));
  });
});
