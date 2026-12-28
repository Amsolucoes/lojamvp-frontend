// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useOcultarAvaliacaoSite } from './useOcultarAvaliacaoSite';

const sucesso = vi.fn();
const erro = vi.fn();
const patch = vi.fn();
vi.mock('../context/ToastContext', () => ({ useToast: () => ({ sucesso, erro }) }));
vi.mock('../services/api', () => ({ api: { patch: (...a: unknown[]) => patch(...a) } }));

beforeEach(() => { sucesso.mockReset(); erro.mockReset(); patch.mockReset(); });

describe('useOcultarAvaliacaoSite', () => {
  it('oculta: chama o servidor, avisa quem chamou e mostra a mensagem', async () => {
    patch.mockResolvedValue({ id: 7, oculta: true });
    const aoAlterar = vi.fn();
    const { result } = renderHook(() => useOcultarAvaliacaoSite(aoAlterar));
    await act(async () => { await result.current.alternar(7, true); });
    expect(patch).toHaveBeenCalledWith('/api/chacara/reservas/7/avaliacao-site', { oculta: true });
    expect(aoAlterar).toHaveBeenCalledWith(7, true);
    expect(sucesso).toHaveBeenCalledWith('Comentário oculto do site.');
    expect(result.current.salvandoId).toBeNull();
  });

  it('mostrar de novo: mensagem diferente', async () => {
    patch.mockResolvedValue({ id: 7, oculta: false });
    const aoAlterar = vi.fn();
    const { result } = renderHook(() => useOcultarAvaliacaoSite(aoAlterar));
    await act(async () => { await result.current.alternar(7, false); });
    expect(aoAlterar).toHaveBeenCalledWith(7, false);
    expect(sucesso).toHaveBeenCalledWith('Comentário visível no site.');
  });

  it('enquanto salva, informa qual reserva está salvando', async () => {
    let liberar: (v: unknown) => void = () => {};
    patch.mockReturnValue(new Promise(r => { liberar = r; }));
    const { result } = renderHook(() => useOcultarAvaliacaoSite(vi.fn()));
    let promessa: Promise<void> = Promise.resolve();
    act(() => { promessa = result.current.alternar(3, true); });
    expect(result.current.salvandoId).toBe(3);
    await act(async () => { liberar({}); await promessa; });
    expect(result.current.salvandoId).toBeNull();
  });

  it('se o servidor recusar, mostra o erro e não altera nada', async () => {
    patch.mockRejectedValue(new Error('Esta reserva ainda não tem avaliação.'));
    const aoAlterar = vi.fn();
    const { result } = renderHook(() => useOcultarAvaliacaoSite(aoAlterar));
    await act(async () => { await result.current.alternar(7, true); });
    expect(erro).toHaveBeenCalledWith('Esta reserva ainda não tem avaliação.');
    expect(aoAlterar).not.toHaveBeenCalled();
    expect(sucesso).not.toHaveBeenCalled();
    expect(result.current.salvandoId).toBeNull();
  });
});
