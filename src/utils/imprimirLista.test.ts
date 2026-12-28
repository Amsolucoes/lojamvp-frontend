// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { htmlParaCelular, imprimirLista } from './imprimirLista';

const HTML_BASE = '<!doctype html><html><head><meta charset="utf-8" /><title>t</title><style>body{margin:0}</style></head><body><h1>Contas a pagar</h1><table><tr><td>x</td></tr></table></body></html>';

describe('htmlParaCelular', () => {
  it('põe a barra com Voltar e Imprimir logo no começo do corpo', () => {
    const html = htmlParaCelular(HTML_BASE, 'https://app.exemplo.com');
    expect(html).toContain('<body><div class="barra-app">');
    expect(html).toContain('Voltar');
    expect(html).toContain('Imprimir / Salvar PDF');
    expect(html.indexOf('barra-app')).toBeLessThan(html.indexOf('Contas a pagar</h1>'));
  });

  it('a barra não sai na impressão', () => {
    expect(htmlParaCelular(HTML_BASE, 'https://app.exemplo.com')).toMatch(/@media print\s*{\s*\.barra-app\s*{\s*display:\s*none/);
  });

  it('Voltar fecha a aba e, se não fechar, volta para o app', () => {
    const html = htmlParaCelular(HTML_BASE, 'https://app.exemplo.com');
    expect(html).toContain('window.close()');
    expect(html).toContain("location.href='https://app.exemplo.com/'");
  });

  it('usa a largura do celular (sem isso a página abre larga e corta os botões)', () => {
    expect(htmlParaCelular(HTML_BASE, 'https://x.com')).toContain('<meta name="viewport" content="width=device-width, initial-scale=1" />');
  });

  it('tabela larga rola para o lado em vez de estourar a tela', () => {
    const html = htmlParaCelular(HTML_BASE, 'https://x.com');
    expect(html).toContain('<div class="rolagem-tabela"><table>');
    expect(html).toContain('</table></div>');
  });

  it('continua imprimindo sozinho ao abrir', () => {
    expect(htmlParaCelular(HTML_BASE, 'https://x.com')).toContain('window.print()');
  });

  it('a origem entra com segurança no script (aspas e barras escapadas)', () => {
    const html = htmlParaCelular(HTML_BASE, "https://x.com'</script><script>alert(1)");
    expect(html).not.toContain("'</script><script>alert(1)");
  });
});

describe('imprimirLista no celular', () => {
  const abrir = vi.fn();
  const escrito: string[] = [];

  beforeEach(() => {
    escrito.length = 0;
    abrir.mockReset();
    abrir.mockReturnValue({ document: { open: vi.fn(), write: (h: string) => escrito.push(h), close: vi.fn() } });
    vi.stubGlobal('open', abrir);
    window.matchMedia = ((q: string) => ({ matches: q.includes('768'), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false })) as typeof window.matchMedia;
  });
  afterEach(() => { vi.unstubAllGlobals(); });

  const opcoes = { tipo: 'pagar' as const, loja: 'Loja', periodo: 'Dezembro 2026', filtros: [], linhas: [{ descricao: 'Aluguel', vencimento: '2026-12-10', valor: 1200, status: 'pendente' }] };

  it('abre uma aba com o relatório e a barra de Voltar', () => {
    imprimirLista(opcoes);
    expect(abrir).toHaveBeenCalledWith('', '_blank');
    expect(escrito).toHaveLength(1);
    expect(escrito[0]).toContain('Aluguel');
    expect(escrito[0]).toContain('barra-app');
    expect(escrito[0]).toContain('Voltar');
  });
});
