// Visual dos cartões no novo financeiro (celular): cor do cartão, bandeira, situação da fatura e totais do mês.
import { BANDEIRAS } from './bandeiras';
import { BANCOS } from './bancos';
import { corDoBanco, corDoTexto, fundoDoCartao } from './visualNovo';
import type { FaturaNova } from './cartoesNovo';

const semAcento = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const GENERICAS = new Set(['banco', 'bank', 'bancos', 'conta', 'credito', 'cartao', 'digital', 'investimentos', 'pagamentos']);
const APELIDOS: Record<string, string[]> = { bb: ['bb', 'ourocard'], c6: ['c6'], caixa: ['caixa', 'cef'], mercadopago: ['mercadopago', 'mpago'], btgpactual: ['btg'], inter: ['inter'], willbank: ['will'], pagbank: ['pagseguro', 'pagbank'] };

/** Descobre de que banco é o cartão pelo nome ("Itaú Azul" → itaú, "Caixa Empresarial" → caixa). Sem pista no nome, usa o banco da conta. */
export function bancoDoCartao(nomeCartao: string, bancoDaConta?: string | null): string | null {
  const nome = semAcento(nomeCartao);
  const palavras = nome.split(/[^a-z0-9]+/).filter(Boolean);
  const junto = palavras.join('');
  for (const b of BANCOS) {
    if (b.id === 'outro') continue;
    const chaves = new Set<string>([b.id, ...(APELIDOS[b.id] ?? []), ...semAcento(b.nome).split(/[^a-z0-9]+/).filter(p => p.length >= 3 && !GENERICAS.has(p))]);
    for (const chave of chaves) {
      if (palavras.includes(chave) || (chave.length >= 4 && junto.includes(chave))) return b.id;
    }
  }
  return bancoDaConta && bancoDaConta !== 'outro' ? bancoDaConta : null;
}

/** Fundos que não são de uma cor só (a Caixa é azul com amarelo). */
const FUNDOS_ESPECIAIS: Record<string, string> = {
  caixa: 'linear-gradient(135deg, #005ca9 0%, #0070ad 58%, #f39200 130%)',
};

/** Cartões de loja/marca: reconhecidos pelo nome (palavra inteira). A cor da marca vence a do banco. */
const MARCAS: Array<{ chaves: string[]; fundo: string; texto: '#ffffff' | '#111111' }> = [
  { chaves: ['vuon'], fundo: 'linear-gradient(135deg, #0b2a6f 0%, #123a8f 100%)', texto: '#ffffff' },
  { chaves: ['atacadao'], fundo: 'linear-gradient(115deg, #f58220 0%, #f58220 86%, #1b9a49 86%, #1b9a49 93%, #f58220 93%, #f58220 100%)', texto: '#ffffff' },
  { chaves: ['stilo'], fundo: 'linear-gradient(135deg, #111111 0%, #2b2b2b 100%)', texto: '#ffffff' },
  { chaves: ['carrefour'], fundo: 'linear-gradient(135deg, #004e9a 0%, #0a6bc8 80%, #e30613 130%)', texto: '#ffffff' },
  { chaves: ['renner'], fundo: 'linear-gradient(135deg, #d71920 0%, #a8121a 100%)', texto: '#ffffff' },
  { chaves: ['havan'], fundo: 'linear-gradient(135deg, #0b3d91 0%, #1558c0 100%)', texto: '#ffffff' },
  { chaves: ['magalu', 'magazine'], fundo: 'linear-gradient(135deg, #0086ff 0%, #0a63c9 100%)', texto: '#ffffff' },
];
function marcaDoCartao(nome: string) {
  const palavras = semAcento(nome).split(/[^a-z0-9]+/).filter(Boolean);
  return MARCAS.find(m => m.chaves.some(c => palavras.includes(c)));
}

/** Cores para o usuário escolher à mão (além da automática). */
export const CORES_DO_CARTAO = [
  { nome: 'Preto', hex: '#111111' }, { nome: 'Azul escuro', hex: '#0b2a6f' }, { nome: 'Azul', hex: '#1d6fe8' },
  { nome: 'Roxo', hex: '#8a05be' }, { nome: 'Vermelho', hex: '#d71920' }, { nome: 'Laranja', hex: '#f58220' },
  { nome: 'Amarelo', hex: '#ffcc00' }, { nome: 'Verde', hex: '#1b9a49' }, { nome: 'Cinza', hex: '#6b7280' },
  { nome: 'Branco', hex: '#ffffff' },
];
export const ehCorValida = (c: string) => /^#[0-9a-fA-F]{6}$/.test(c);

export function visualDoCartao(nomeCartao: string, bancoDaConta?: string | null, corEscolhida?: string | null): { fundo: string; texto: string; banco: string | null } {
  const banco = bancoDoCartao(nomeCartao, bancoDaConta);
  if (corEscolhida && ehCorValida(corEscolhida)) return { fundo: fundoDoCartao(corEscolhida), texto: corDoTexto(corEscolhida), banco };
  const marca = marcaDoCartao(nomeCartao);
  if (marca) return { fundo: marca.fundo, texto: marca.texto, banco };
  const cor = corDoBanco(banco);
  return { fundo: (banco && FUNDOS_ESPECIAIS[banco]) || fundoDoCartao(cor), texto: corDoTexto(cor), banco };
}

/** "MASTERCARD" para o canto do cartão; vazio sem bandeira. */
export const rotuloDaBandeira = (id?: string | null) => (BANDEIRAS.find(b => b.id === id)?.nome ?? '').toUpperCase();

// ---------- situação da fatura ----------
const MESES_CURTOS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
export const dataPorExtenso = (iso: string) => `${Number(iso.slice(8, 10))} ${MESES_CURTOS[Number(iso.slice(5, 7)) - 1] ?? ''}`.trim();
const diasEntre = (de: string, ate: string) => Math.round((Date.parse(`${ate.slice(0, 10)}T12:00:00Z`) - Date.parse(`${de.slice(0, 10)}T12:00:00Z`)) / 86400000);
const dias = (n: number) => `${n} ${n === 1 ? 'dia' : 'dias'}`;

/** Dia em que a fatura do mês (a que vence em ano/mes) fecha: no mesmo mês se fecha antes de vencer, senão no anterior. */
export function dataDeFechamento(ano: number, mes: number, diaFechamento: number, diaVencimento: number): string {
  const mesFecha = diaFechamento < diaVencimento ? mes : mes - 1;
  const a = mesFecha < 1 ? ano - 1 : ano, m = mesFecha < 1 ? 12 : mesFecha;
  return `${a}-${String(m).padStart(2, '0')}-${String(Math.min(Math.max(diaFechamento, 1), 28)).padStart(2, '0')}`;
}

export type TomChip = 'ok' | 'aviso' | 'atraso' | 'neutro';
/** O selinho da fatura: "✓ Paga em 12 dez", "Vencida há 11 dias", "Vence em 3 dias", "Aberta · fecha em 4 dias"… */
export function chipDaFatura(
  f: Pick<FaturaNova, 'total' | 'status' | 'vencimento'> & { pagoEm?: string | null },
  cartao: { diaFechamento: number; diaVencimento: number }, ano: number, mes: number, hoje: string,
): { texto: string; tom: TomChip } {
  if (!(f.total > 0)) return { texto: 'Sem compras', tom: 'neutro' };
  if (f.status === 'pago') return { texto: f.pagoEm ? `✓ Paga em ${dataPorExtenso(f.pagoEm)}` : '✓ Paga', tom: 'ok' };
  if (f.status === 'financiada') return { texto: 'Parcelada', tom: 'neutro' };
  const venc = f.vencimento ? f.vencimento.slice(0, 10) : '';
  const fechamento = dataDeFechamento(ano, mes, cartao.diaFechamento, cartao.diaVencimento);
  if (hoje <= fechamento && cartao.diaFechamento > 0) {
    const faltam = diasEntre(hoje, fechamento);
    return { texto: faltam === 0 ? 'Aberta · fecha hoje' : `Aberta · fecha em ${dias(faltam)}`, tom: 'neutro' };
  }
  const parcial = f.status === 'parcial' ? 'Paga em parte · ' : '';
  if (!venc) return { texto: f.status === 'parcial' ? 'Paga em parte' : 'Fechada', tom: 'aviso' };
  if (venc < hoje) return { texto: `${parcial}Vencida há ${dias(diasEntre(venc, hoje))}`, tom: 'atraso' };
  if (venc === hoje) return { texto: `${parcial}Vence hoje`, tom: 'aviso' };
  return { texto: `${parcial}Vence em ${dias(diasEntre(hoje, venc))}`, tom: 'aviso' };
}

/** Total das faturas do mês e quanto ainda falta pagar (o que já foi pago não conta). */
export function resumoDasFaturas(faturas: Array<Pick<FaturaNova, 'total' | 'status' | 'restante'> | null | undefined>) {
  let total = 0, falta = 0;
  for (const f of faturas) {
    if (!f) continue;
    total += f.total;
    if (f.status !== 'pago') falta += Math.max(0, f.restante ?? f.total);
  }
  return { total, falta };
}

/** Do mais novo para o mais antigo, por dia, com o total de cada dia. */
export function agruparComprasPorDia<T extends { data: string; valor: number }>(lista: T[]): Array<{ data: string; itens: T[]; total: number }> {
  const mapa = new Map<string, T[]>();
  for (const l of lista) mapa.set(l.data, [...(mapa.get(l.data) ?? []), l]);
  return [...mapa.keys()].sort((a, b) => b.localeCompare(a)).map(data => {
    const itens = mapa.get(data) as T[];
    return { data, itens, total: itens.reduce((s, i) => s + i.valor, 0) };
  });
}
