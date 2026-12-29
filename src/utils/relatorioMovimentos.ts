// Relatório (PDF) dos movimentos do novo financeiro: resumo do que está na tela e a lista, pronta para imprimir ou salvar em PDF.
import { abrirRelatorio } from './imprimirLista';
import { situacaoDe, totaisMovimentos, valorComSinal, diasDeAtraso, type Movimento } from './movimentosNovo';

export interface OpcoesRelatorioMovimentos {
  loja: string;
  periodo: string;       // "dezembro de 2026"
  filtros: string[];     // o que está filtrado na tela
  movimentos: Movimento[]; // já filtrados, na ordem que vai para o papel
  hoje: string;          // AAAA-MM-DD
}

const moeda = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const dataBr = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
const esc = (t: string | null | undefined) => (t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function rotuloSituacao(m: Movimento, hoje: string): string {
  const s = situacaoDe(m, hoje);
  if (s === 'pago') return m.tipo === 'receita' ? 'Recebido' : 'Pago';
  if (s === 'atrasado') return `Atrasado ${diasDeAtraso(m, hoje)}d`;
  return s === 'hoje' ? 'Vence hoje' : 'A vencer';
}

/** O documento completo (HTML) do relatório. */
export function montarHtmlMovimentos({ loja, periodo, filtros, movimentos, hoje }: OpcoesRelatorioMovimentos): string {
  const t = totaisMovimentos(movimentos);
  const pendentes = movimentos.filter(m => !m.pago);
  const aPagar = pendentes.filter(m => m.tipo === 'despesa').reduce((s, m) => s + m.valor, 0);
  const aReceber = pendentes.filter(m => m.tipo === 'receita').reduce((s, m) => s + m.valor, 0);
  const ordenados = [...movimentos].sort((a, b) => a.data.localeCompare(b.data));
  const linhas = ordenados.map(m => {
    const s = situacaoDe(m, hoje);
    const sinal = valorComSinal(m);
    return `<tr class="${s}">
      <td>${dataBr(m.data)}</td>
      <td>${esc(m.descricao)}${m.parcela ? ` (${esc(m.parcela)})` : ''}<small>${esc(m.observacao)}</small></td>
      <td>${esc(m.categoria) || '—'}</td>
      <td class="sit">${esc(rotuloSituacao(m, hoje))}</td>
      <td class="num ${sinal < 0 ? 'saida' : 'entrada'}">${sinal < 0 ? '−' : '+'}${moeda(Math.abs(sinal))}</td>
    </tr>`;
  }).join('');
  const n = movimentos.length;
  return `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8" />
<title>Movimentos — ${esc(periodo)}</title>
<style>
  @page { size: A4; margin: 14mm 12mm; }
  * { box-sizing: border-box; }
  body { font-family: Arial, Helvetica, sans-serif; color: #1a1d29; font-size: 11px; margin: 0; }
  h1 { font-size: 18px; margin: 0 0 2px; }
  .sub { color: #565b70; margin-bottom: 4px; }
  .filtros { color: #565b70; font-size: 10px; margin-bottom: 10px; }
  .resumo { display: flex; gap: 10px; margin: 10px 0 14px; flex-wrap: wrap; }
  .resumo div { flex: 1; min-width: 110px; border: 1px solid #d0d3de; border-radius: 6px; padding: 7px 9px; }
  .resumo span { display: block; font-size: 9px; text-transform: uppercase; color: #565b70; letter-spacing: .04em; }
  .resumo strong { font-size: 13px; }
  table { width: 100%; border-collapse: collapse; }
  thead { display: table-header-group; }
  th { text-align: left; font-size: 9px; text-transform: uppercase; letter-spacing: .04em; color: #565b70; border-bottom: 2px solid #1a1d29; padding: 5px 6px; }
  td { padding: 5px 6px; border-bottom: 1px solid #e2e4ec; vertical-align: top; }
  td small { display: block; color: #8a8fa3; font-size: 9px; }
  tr { page-break-inside: avoid; }
  .num { text-align: right; white-space: nowrap; font-weight: 600; }
  .entrada { color: #15803d; }
  .saida { color: #b91c1c; }
  .sit { white-space: nowrap; font-weight: 600; }
  tr.pago td { color: #6b7080; }
  tr.atrasado .sit { color: #b91c1c; }
  .rodape { margin-top: 12px; font-size: 9px; color: #8a8fa3; }
</style></head>
<body>
  <h1>Movimentos</h1>
  <div class="sub">${esc(loja)}${loja ? ' · ' : ''}${esc(periodo)}</div>
  ${filtros.length ? `<div class="filtros">Filtros: ${filtros.map(esc).join(' · ')}</div>` : ''}
  <div class="resumo">
    <div><span>Entradas</span><strong class="entrada">${moeda(t.entradas)}</strong></div>
    <div><span>Saídas</span><strong class="saida">${moeda(t.saidas)}</strong></div>
    <div><span>Saldo</span><strong class="${t.saldo < 0 ? 'saida' : 'entrada'}">${moeda(t.saldo)}</strong></div>
    <div><span>A pagar</span><strong>${moeda(aPagar)}</strong></div>
    <div><span>A receber</span><strong>${moeda(aReceber)}</strong></div>
  </div>
  <table>
    <thead><tr><th>Data</th><th>Descrição</th><th>Categoria</th><th>Situação</th><th class="num">Valor</th></tr></thead>
    <tbody>${linhas}</tbody>
  </table>
  <div class="rodape">${n} movimento${n !== 1 ? 's' : ''} · Emitido em ${new Date().toLocaleString('pt-BR')}</div>
</body></html>`;
}

/** Abre o relatório para imprimir ou salvar em PDF. */
export function imprimirMovimentos(opcoes: OpcoesRelatorioMovimentos) {
  abrirRelatorio(montarHtmlMovimentos(opcoes));
}
