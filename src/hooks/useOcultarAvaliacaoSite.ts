import { useState } from 'react';
import { api } from '../services/api';
import { useToast } from '../context/ToastContext';

/**
 * Esconde/mostra o comentário de uma avaliação no site público da chácara.
 * `aoAlterar` recebe a reserva e o novo estado depois que o servidor confirma.
 */
export function useOcultarAvaliacaoSite(aoAlterar: (reservaId: number, oculta: boolean) => void) {
  const { sucesso, erro } = useToast();
  const [salvandoId, setSalvandoId] = useState<number | null>(null);

  async function alternar(reservaId: number, oculta: boolean) {
    setSalvandoId(reservaId);
    try {
      await api.patch(`/api/chacara/reservas/${reservaId}/avaliacao-site`, { oculta });
      aoAlterar(reservaId, oculta);
      sucesso(oculta ? 'Comentário oculto do site.' : 'Comentário visível no site.');
    } catch (e) {
      erro((e as Error).message);
    } finally {
      setSalvandoId(null);
    }
  }

  return { salvandoId, alternar };
}
