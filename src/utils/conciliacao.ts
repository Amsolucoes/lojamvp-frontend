import { dataLocalISO } from './data';

// Regras puras da tela "Conciliação bancária" (extrato OFX): formatação, escolhas do usuário, pedido do lote e filtros.
// Datas: o servidor manda o DIA ao meio-dia UTC ("2026-12-03T12:00:00Z"). O dia é lido do próprio texto (nunca com new Date),
// para não "virar o dia" no fuso de Campo Grande (UTC-4).

export type SituacaoLinha = 'pendente' | 'conciliada' | 'criada' | 'ignorada';

export interface Candidato { lancamentoId: string; descricao: string; valor: number; vencimento: string; pontos: number; motivo: string; valorDiferente: boolean }
export interface TransferenciaExistente { grupoId: string; valor: number; data: string; observacao: string | null }
export interface Sugestao {
  candidatos: Candidato[]; jaLancado: Candidato | null; dica: string | null; textoDica: string | null; ambigua: boolean;
  cartaoSugeridoId?: string | null; cartaoSugeridoNome?: string | null; transferenciaExistente?: TransferenciaExistente | null;
}
export interface FaturaDaLinha { faturaId: string; cartaoNome: string; ano: number; mes: number; status: string; antecipado: boolean }
export interface TransferenciaDaLinha { grupoId: string; outraContaNome: string | null; valor: number }
export interface LancamentoResumo { id: string; tipo: string; status: string; descricao: string; valor: number; vencimento: string; contaBancariaId: string; contaNome: string | null }
export interface LinhaExtrato {
  id: string; importacaoId: string; contaBancariaId: string; data: string; valor: number; descricao: string; tipo: string; status: SituacaoLinha; decisao: string | null;
  lancamentoId: string | null; lancamento: LancamentoResumo | null; sugestao: Sugestao | null; decididoEm: string | null; decididoPorNome: string | null;
  fatura?: FaturaDaLinha | null; transferencia?: TransferenciaDaLinha | null;
}
export interface ResultadoImportacao {
  importacaoId: string; nomeArquivo: string; periodoInicio: string | null; periodoFim: string | null; qtdLinhas: number; qtdNovas: number; qtdDuplicadas: number;
  arquivoJaImportado: boolean; saldoFinal: number | null; dataSaldoFinal: string | null;
}
export interface ResultadoLote { conciliadas: number; falhas: number; resultados: { linhaId: string; ok: boolean; erro: string | null }[] }
export interface CategoriaSimples { id: string; nome: string; tipo: string; ativa?: boolean; icone?: string | null }

// ── Datas e valores ──────────────────────────────────────────────────────────

const DIA = /^(\d{4})-(\d{2})-(\d{2})/;

export function dataBr(iso?: string | null): string {
  const m = DIA.exec(iso ?? '');
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
}

export function dataCurta(iso?: string | null): string {
  const m = DIA.exec(iso ?? '');
  return m ? `${m[3]}/${m[2]}` : '';
}

export function periodoTexto(inicio?: string | null, fim?: string | null): string {
  const a = dataCurta(inicio);
  const b = dataCurta(fim);
  if (a && b) return `${a} a ${b}`;
  if (a) return `a partir de ${a}`;
  if (b) return `até ${b}`;
  return '';
}

export const valorBr = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }).replace(/\u00a0/g, ' ');
export const ehEntrada = (valor: number) => valor > 0;
export const valorComSinal = (valor: number) => `${valor < 0 ? '−' : '+'} ${valorBr(Math.abs(valor))}`;

// ── Importação ───────────────────────────────────────────────────────────────

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

export function resumoDaImportacao(r: ResultadoImportacao): { texto: string; aviso: string | null } {
  const periodo = periodoTexto(r.periodoInicio, r.periodoFim);
  const texto = `${plural(r.qtdNovas, 'linha nova', 'linhas novas')}, ${plural(r.qtdDuplicadas, 'já importada antes (ignorada)', 'já importadas antes (ignoradas)')}${periodo ? `, período ${periodo}` : ''}`;
  let aviso: string | null = null;
  if (r.arquivoJaImportado) {
    aviso = r.qtdNovas === 0
      ? 'Este arquivo já foi importado antes. Nada de novo foi adicionado.'
      : `Este arquivo já foi importado antes, mas trouxe ${plural(r.qtdNovas, 'linha que ainda não estava', 'linhas que ainda não estavam')} aqui.`;
  }
  return { texto, aviso };
}

export const TAMANHO_MAXIMO_OFX = 2 * 1024 * 1024;

// Formatos aceitos: OFX (e QFX), CSV e Excel (.xlsx). O servidor confere pelo conteúdo; aqui só se evita enviar um arquivo de outro tipo (PDF, .xls antigo...).
export const EXTENSOES_DO_EXTRATO = ['.ofx', '.qfx', '.csv', '.xlsx'];
export const ACEITA_EXTRATO = EXTENSOES_DO_EXTRATO.join(',');

export function erroDoArquivoExtrato(nome: string | null | undefined, tamanho: number): string | null {
  if (!nome) return 'Escolha o arquivo do extrato (OFX, CSV ou Excel).';
  if (tamanho <= 0) return 'O arquivo está vazio.';
  if (tamanho > TAMANHO_MAXIMO_OFX) return 'O arquivo é grande demais (máximo de 2 MB). Baixe um período menor do extrato.';
  if (/\.pdf$/i.test(nome)) return 'PDF não dá para importar. No app ou no site do banco, exporte o extrato em CSV, Excel (.xlsx) ou OFX.';
  if (/\.xls$/i.test(nome)) return 'Arquivo Excel antigo (.xls) não é aceito. Exporte em CSV ou Excel (.xlsx), ou abra e salve como .xlsx.';
  if (!/\.(ofx|qfx|csv|xlsx)$/i.test(nome)) return 'Escolha um arquivo do extrato em OFX, CSV ou Excel (.xlsx).';
  return null;
}

// ── Sugestão e escolha ───────────────────────────────────────────────────────

export const textoDaSugestao = (c: Candidato) => `Parece com: ${c.descricao} — ${valorBr(c.valor)} — vence ${dataCurta(c.vencimento)}`;

// Só vem escolhido sozinho (para facilitar) um candidato forte: valor igual, sem empate e sem dica de fatura/transferência.
// Mesmo assim NADA é confirmado até o usuário clicar.
export function escolhaPadrao(l: LinhaExtrato): string | null {
  if (l.status !== 'pendente' || !l.sugestao || l.sugestao.dica || l.sugestao.ambigua) return null;
  const primeiro = l.sugestao.candidatos[0];
  return primeiro && !primeiro.valorDiferente ? primeiro.lancamentoId : null;
}

export function escolhaDaLinha(l: LinhaExtrato, escolhas: Record<string, string>): string | null {
  if (l.status !== 'pendente') return null;
  return escolhas[l.id] ?? escolhaPadrao(l);
}

export const podeSelecionar = (l: LinhaExtrato, escolhas: Record<string, string>) => escolhaDaLinha(l, escolhas) !== null;

// ── Lote ─────────────────────────────────────────────────────────────────────

export function montarPedidoDoLote(linhas: LinhaExtrato[], selecionadas: ReadonlySet<string>, escolhas: Record<string, string>) {
  const itens: { linhaId: string; lancamentoId: string }[] = [];
  const semEscolha: string[] = [];
  for (const l of linhas) {
    if (!selecionadas.has(l.id) || l.status !== 'pendente') continue;
    const lancamentoId = escolhaDaLinha(l, escolhas);
    if (lancamentoId) itens.push({ linhaId: l.id, lancamentoId });
    else semEscolha.push(l.id);
  }
  return { itens, semEscolha };
}

export function resumoDoLote(r: ResultadoLote): { tipo: 'sucesso' | 'aviso' | 'erro'; texto: string } {
  const erros = r.resultados.filter(x => !x.ok && x.erro).map(x => x.erro as string);
  const primeiro = erros[0] ?? 'veja a lista.';
  if (r.falhas === 0) return { tipo: 'sucesso', texto: `${plural(r.conciliadas, 'linha confirmada', 'linhas confirmadas')}.` };
  if (r.conciliadas === 0) {
    const resto = erros.length > 1 ? ` (e mais ${erros.length - 1})` : '';
    return { tipo: 'erro', texto: `Nenhuma linha foi confirmada. ${r.falhas} com problema: ${primeiro}${resto}` };
  }
  return { tipo: 'aviso', texto: `${plural(r.conciliadas, 'linha confirmada', 'linhas confirmadas')}. ${r.falhas} não foi confirmada: ${primeiro}` };
}

// ── Lista ────────────────────────────────────────────────────────────────────

export interface FiltrosLinhas { status: SituacaoLinha | 'todas'; contaId: string; busca: string; de: string; ate: string; pagina: number; tamanho: number }

export function montarQueryLinhas(f: FiltrosLinhas): string {
  const p: string[] = [`status=${f.status}`];
  if (f.contaId) p.push(`contaBancariaId=${encodeURIComponent(f.contaId)}`);
  if (f.busca.trim()) p.push(`busca=${encodeURIComponent(f.busca.trim())}`);
  if (f.de) p.push(`de=${f.de}`);
  if (f.ate) p.push(`ate=${f.ate}`);
  p.push(`pagina=${f.pagina}`, `tamanho=${f.tamanho}`);
  return p.join('&');
}

const ABAS: { chave: SituacaoLinha; rotulo: string }[] = [
  { chave: 'pendente', rotulo: 'Pendentes' }, { chave: 'conciliada', rotulo: 'Conciliadas' }, { chave: 'criada', rotulo: 'Criadas' }, { chave: 'ignorada', rotulo: 'Ignoradas' },
];

export const contagemDasAbas = (totais?: Partial<Record<SituacaoLinha, number>>) => ABAS.map(a => ({ ...a, qtd: totais?.[a.chave] ?? 0 }));

export const categoriasParaLinha = (categorias: CategoriaSimples[], valor: number) =>
  categorias.filter(c => c.ativa !== false && (c.tipo === 'ambos' || c.tipo === (valor < 0 ? 'pagar' : 'receber')));

export const rotuloDaDecisao = (decisao: string | null): string => {
  switch (decisao) {
    case 'pagou': return 'Confirmada com um lançamento';
    case 'ja_lancado': return 'Já estava lançado';
    case 'criou': return 'Lançamento criado';
    case 'ignorou': return 'Ignorada';
    case 'fatura': return 'Pagamento de fatura de cartão';
    case 'transferiu': return 'Transferência entre contas registrada';
    case 'ja_registrada': return 'Ligada a uma transferência que já estava registrada';
    default: return '';
  }
};

// ── Período rápido ───────────────────────────────────────────────────────────
// Sempre pelo dia do relógio de quem usa (dataLocalISO), nunca por toISOString: em Campo Grande (UTC-4), depois das 20h o UTC já é "amanhã".

export type PeriodoRapido = 'tudo' | 'mes' | '30dias' | 'personalizado';

export function periodoRapido(chave: Exclude<PeriodoRapido, 'personalizado'>, agora: Date = new Date()): { de: string; ate: string } {
  if (chave === 'tudo') return { de: '', ate: '' };
  const hoje = dataLocalISO(agora);
  if (chave === 'mes') return { de: dataLocalISO(new Date(agora.getFullYear(), agora.getMonth(), 1)), ate: hoje };
  return { de: dataLocalISO(new Date(agora.getFullYear(), agora.getMonth(), agora.getDate() - 29)), ate: hoje };
}

export function periodoAtual(de: string, ate: string, agora: Date = new Date()): PeriodoRapido {
  if (!de && !ate) return 'tudo';
  for (const chave of ['mes', '30dias'] as const) {
    const p = periodoRapido(chave, agora);
    if (p.de === de && p.ate === ate) return chave;
  }
  return 'personalizado';
}

// ── Pagar fatura de cartão e transferência (a partir do extrato) ─────────────

export type ModoFatura = 'total' | 'parcelado' | 'parcial' | 'antecipado';
export interface MesDaFatura { ano: number; mes: number; vencimento: string; status: string }
export interface PrevisaoFatura {
  cartaoId: string; cartaoNome: string; taxaJurosMensal: number; ano: number; mes: number; vencimento: string; status: string;
  totalCompras: number; antecipado: number; parcelasDoMes: number; devido: number; valorDoExtrato: number; formaSugerida: ModoFatura; meses: MesDaFatura[];
}
export interface CartaoSimples { id: string; nome: string; ativo?: boolean; taxaJurosMensal?: number }
export interface DadosPagarFatura { cartaoId: string; ano: number; mes: number; modo: ModoFatura; totalParcelas: number; primeiraParcela: string }

export const ROTULO_MODO_FATURA: Record<ModoFatura, string> = {
  total: 'Paguei a fatura toda', parcelado: 'Parcelei o resto da fatura', parcial: 'Paguei só uma parte', antecipado: 'Antecipei (adiantei) compras',
};

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export const nomeDoMes = (ano: number, mes: number) => `${MESES[(mes - 1 + 12) % 12]} de ${ano}`;

export const cartoesAtivos = (cartoes: CartaoSimples[]) => cartoes.filter(c => c.ativo !== false);

// Mesma conta do servidor (FaturaRegras.ValorDaParcelaFinanciada): juros simples de (taxa × parcelas), dividido pelas parcelas, em centavos
export function parcelaDoFinanciamento(valorFinanciar: number, taxaJurosMensal: number, parcelas: number): number {
  if (parcelas < 1 || valorFinanciar <= 0) return 0;
  return Math.round((valorFinanciar * (1 + (taxaJurosMensal / 100) * parcelas) / parcelas) * 100) / 100;
}

export const restanteAParcelar = (devido: number, entrada: number) => Math.max(0, Math.round((devido - entrada) * 100) / 100);

// Mesma regra do servidor: devolve o motivo de não poder enviar (ou null)
export function erroDoPagamentoDeFatura(p: PrevisaoFatura | null, modo: ModoFatura, parcelas: number): string | null {
  if (!p) return 'Escolha o cartão e espere a fatura carregar.';
  const v = p.valorDoExtrato;
  if (p.status === 'pago') return 'Esta fatura já está paga. Escolha outro mês.';
  switch (modo) {
    case 'total':
      if (p.devido <= 0) return 'Esta fatura não tem nada a pagar.';
      return Math.abs(p.devido - v) <= Math.max(1, v * 0.01) ? null : `O valor do extrato (${valorBr(v)}) é diferente do total da fatura (${valorBr(p.devido)}). Escolha parcelar o resto, pagar só uma parte ou antecipação.`;
    case 'parcial':
      return v < p.devido ? null : `Para pagar só uma parte, o valor do extrato (${valorBr(v)}) tem que ser menor que o total da fatura (${valorBr(p.devido)}).`;
    case 'parcelado':
      if (v >= p.devido) return `Para parcelar o resto, o valor do extrato (${valorBr(v)}) tem que ser menor que o total da fatura (${valorBr(p.devido)}): ele é a entrada.`;
      return Number.isInteger(parcelas) && parcelas >= 2 && parcelas <= 24 ? null : 'Escolha entre 2 e 24 parcelas.';
    default:
      return p.antecipado + v <= p.totalCompras ? null : 'O valor adiantado não pode ultrapassar o total da fatura.';
  }
}

export function pedidoDePagarFatura(d: DadosPagarFatura) {
  const base = { cartaoId: d.cartaoId, ano: d.ano, mes: d.mes, modo: d.modo };
  if (d.modo !== 'parcelado') return base;
  return { ...base, totalParcelas: d.totalParcelas, primeiraParcela: d.primeiraParcela || null };
}

export const textoDoCartaoSugerido = (nome?: string | null) => (nome ? `Parece pagamento do cartão ${nome}.` : '');

export function pedidoDeTransferencia(contaOutraId: string, existente: TransferenciaExistente | null | undefined, usarExistente: boolean) {
  return usarExistente && existente ? { contaOutraId, transferenciaGrupoId: existente.grupoId } : { contaOutraId };
}

// Contas que podem ser a "outra ponta" da transferência: ativas e diferentes da conta do extrato
export const contasParaTransferencia = <T extends { id: string; ativa?: boolean }>(contas: T[], contaDaLinhaId: string) =>
  contas.filter(c => c.ativa !== false && c.id !== contaDaLinhaId);

// ── Data do lançamento criado pelo extrato ───────────────────────────────────
// O banco pode lançar no dia útil seguinte (débito de sábado aparece na segunda): o usuário pode informar o dia real.

export const diaDaLinha = (linha: { data: string }) => DIA.exec(linha.data)?.slice(1, 4).join('-') ?? '';

export function erroDaDataDoLancamento(data: string, hoje: string = dataLocalISO()): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) return 'Informe a data.';
  if (data < '2000-01-01') return 'A data precisa ser de 2000 em diante.';
  if (data > hoje) return 'A data não pode ser no futuro.';
  return null;
}

// ── Visual do celular (novo financeiro) ──────────────────────────────────────

const MESES_CURTOS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
/** "1 dez" (o dia é lido do texto, sem fuso). */
export function dataExtenso(iso?: string | null): string {
  const m = DIA.exec(iso ?? '');
  return m ? `${Number(m[3])} ${MESES_CURTOS[Number(m[2]) - 1] ?? ''}`.trim() : '';
}

export type AcaoDaLinha = 'm' | 'n' | 't' | 'i';

/** A cor/tipo da linha: as decididas pelo status; as pendentes pelo que está escolhido no seletor ("m", "n", "t:<conta>" ou "i"). */
export function acaoDaLinha(l: Pick<LinhaExtrato, 'status'>, plano: string): AcaoDaLinha {
  if (l.status === 'ignorada') return 'i';
  if (l.status === 'conciliada') return 'm';
  if (l.status === 'criada') return 'n';
  const c = plano.charAt(0);
  return c === 'm' || c === 't' || c === 'i' ? c : 'n';
}

/** O que a linha pendente faz por padrão: conciliar se já tem conta parecida; transferência se parece uma e só há uma outra conta; senão criar lançamento. */
export function planoPadraoDaLinha(l: LinhaExtrato, escolhas: Record<string, string>, outrasContas: string[]): string {
  if (escolhaDaLinha(l, escolhas)) return 'm';
  if (l.sugestao?.transferenciaExistente && outrasContas.length === 1) return `t:${outrasContas[0]}`;
  return 'n';
}

/** Os "chips" do alto da conciliação no celular e o total do extrato (só das linhas que estão na tela). */
export function resumoDasLinhas(linhas: LinhaExtrato[], planoDa: (l: LinhaExtrato) => string, ignoradasNoTotal = 0) {
  const r = { conciliar: 0, novos: 0, transferencias: 0, ignorar: ignoradasNoTotal, entradas: 0, saidas: 0 };
  for (const l of linhas) {
    if (l.valor > 0) r.entradas += l.valor; else r.saidas += -l.valor;
    if (l.status !== 'pendente') continue;
    const a = acaoDaLinha(l, planoDa(l));
    if (a === 'm') r.conciliar++; else if (a === 't') r.transferencias++; else if (a === 'i') r.ignorar++; else r.novos++;
  }
  return r;
}

export interface PlanoAplicado { conciliar: { linhaId: string; lancamentoId: string }[]; criar: { linha: LinhaExtrato; categoriaId: string | null }[]; transferir: { linha: LinhaExtrato; contaOutraId: string }[]; ignorar: LinhaExtrato[]; semCategoria: number }

/** Separa o que o "Aplicar conciliação" vai fazer: conciliar (em lote), criar lançamentos, registrar transferências e ignorar. */
export function montarPlano(linhas: LinhaExtrato[], planoDa: (l: LinhaExtrato) => string, escolhas: Record<string, string>, categorias: Record<string, string>): PlanoAplicado {
  const r: PlanoAplicado = { conciliar: [], criar: [], transferir: [], ignorar: [], semCategoria: 0 };
  for (const l of linhas) {
    if (l.status !== 'pendente') continue;
    const plano = planoDa(l);
    if (plano === 'm') { const id = escolhaDaLinha(l, escolhas); if (id) r.conciliar.push({ linhaId: l.id, lancamentoId: id }); }
    else if (plano.startsWith('t:')) r.transferir.push({ linha: l, contaOutraId: plano.slice(2) });
    else if (plano === 'i') r.ignorar.push(l);
    else {
      const cat = categorias[l.id] || null;
      if (!cat && l.valor < 0) r.semCategoria++;   // despesa precisa de categoria; receita pode ficar sem
      r.criar.push({ linha: l, categoriaId: cat });
    }
  }
  return r;
}
