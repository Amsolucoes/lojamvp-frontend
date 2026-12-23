import { dataLocalISO } from './data';
// Regras puras da tela "Receber pagamento" da carteira (fiado): quais compras estão sendo pagas, quanto sugerir,
// o que validar e como montar o pedido para a API. Sem nenhuma compra marcada vale a regra de sempre
// (valor livre, as compras mais antigas são abatidas primeiro).

export interface CompraEmAberto { vendaId: string; data: string; valor: number; emAberto: number }

export interface PedidoRecebimento {
  valor: number;
  formaPagamento: string;
  data: string;
  observacao: string | null;
  contaBancariaId: string | null;
  vendasIds?: string[];
}

export const fmtMoeda = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
export const fmtDataCarteira = (iso: string) => new Date(iso).toLocaleDateString('pt-BR', { timeZone: 'UTC' });
export const hojeISO = () => dataLocalISO();

// Compara em centavos para não tropeçar em 0,1 + 0,2
const centavos = (n: number) => Math.round(n * 100);

// Marca ou desmarca uma compra (devolve uma lista nova)
export function alternarMarcada(marcadas: string[], vendaId: string): string[] {
  return marcadas.includes(vendaId) ? marcadas.filter(id => id !== vendaId) : [...marcadas, vendaId];
}

// Só vale marcada que ainda está em aberto, na ordem da lista (da mais antiga para a mais nova)
export function marcadasEmAberto(emAberto: CompraEmAberto[], marcadas: string[]): CompraEmAberto[] {
  return emAberto.filter(c => marcadas.includes(c.vendaId));
}

// Quanto falta nas compras marcadas
export function somaEmAbertoMarcadas(emAberto: CompraEmAberto[], marcadas: string[]): number {
  return centavos(marcadasEmAberto(emAberto, marcadas).reduce((s, c) => s + c.emAberto, 0)) / 100;
}

// Valor sugerido: o que falta nas marcadas; sem marcadas, o saldo todo
export function valorSugerido(saldo: number, emAberto: CompraEmAberto[], marcadas: string[]): number {
  return marcadasEmAberto(emAberto, marcadas).length > 0 ? somaEmAbertoMarcadas(emAberto, marcadas) : saldo;
}

// Mensagem de erro (ou null): valor > 0, não passa do saldo e, havendo marcadas, não passa do que falta nelas
export function validarRecebimento(p: { valor: number; saldo: number; emAberto: CompraEmAberto[]; marcadas: string[] }): string | null {
  if (!(p.valor > 0)) return 'Informe um valor maior que zero.';
  if (centavos(p.valor) > centavos(p.saldo)) return 'Maior que o saldo devedor.';
  if (marcadasEmAberto(p.emAberto, p.marcadas).length > 0) {
    const falta = somaEmAbertoMarcadas(p.emAberto, p.marcadas);
    if (centavos(p.valor) > centavos(falta)) return `Maior que o que falta nas compras marcadas (${fmtMoeda(falta)}).`;
  }
  return null;
}

// Pedido para POST /api/clientes/{id}/carteira/pagamentos. Sem marcadas, não manda vendasIds (comportamento de sempre).
export function montarPedidoRecebimento(p: {
  valor: number; forma: string; data: string; obs: string; contaId: string; emAberto: CompraEmAberto[]; marcadas: string[];
}): PedidoRecebimento {
  const escolhidas = marcadasEmAberto(p.emAberto, p.marcadas).map(c => c.vendaId);
  return {
    valor: p.valor,
    formaPagamento: p.forma,
    data: p.data,
    observacao: p.obs.trim() || null,
    contaBancariaId: p.contaId || null,
    ...(escolhidas.length > 0 ? { vendasIds: escolhidas } : {}),
  };
}
