// Ao abrir a fatura de um cartão: se a fatura que já fechou está PAGA, abre direto na fatura EM ABERTO, que mostra o que já vai vir
// para o próximo mês. Se a fechada ainda não foi paga, continua abrindo no mês de hoje (como sempre foi).
export interface ReferenciasDaFatura {
  aberta: { ano: number; mes: number };
  fechada: { ano: number; mes: number; total: number; status: string };
}

export function mesInicialDaFatura(refs: ReferenciasDaFatura | null | undefined, hoje: { ano: number; mes: number }): { ano: number; mes: number } {
  if (refs?.fechada?.status === 'pago' && refs.aberta) return { ano: refs.aberta.ano, mes: refs.aberta.mes };
  return hoje;
}

// Busca as referências (aberta/fechada) e decide em que mês a fatura abre. Nunca falha: se a busca der erro, abre no mês de hoje.
export async function resolverFaturaInicial(
  buscarReferencias: () => Promise<ReferenciasDaFatura>,
  hoje: { ano: number; mes: number },
): Promise<{ referencias: ReferenciasDaFatura | null; alvo: { ano: number; mes: number } }> {
  try {
    const referencias = await buscarReferencias();
    return { referencias, alvo: mesInicialDaFatura(referencias, hoje) };
  } catch {
    return { referencias: null, alvo: hoje };
  }
}

export function mesDeHoje(agora: Date = new Date()): { ano: number; mes: number } {
  return { ano: agora.getFullYear(), mes: agora.getMonth() + 1 };
}
