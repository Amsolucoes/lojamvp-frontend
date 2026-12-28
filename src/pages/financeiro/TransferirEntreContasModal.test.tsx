// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TransferirEntreContasModal } from './TransferirEntreContasModal';
import { dataLocalISO } from '../../utils/data';

const sucesso = vi.fn();
const erro = vi.fn();
const post = vi.fn();
vi.mock('../../context/ToastContext', () => ({ useToast: () => ({ sucesso, erro }) }));
vi.mock('../../services/api', () => ({ api: { post: (...a: unknown[]) => post(...a) } }));
vi.mock('../../components/InputMoeda', () => ({
  InputMoeda: ({ value, onChange }: { value: number; onChange: (v: number) => void }) => (
    <input aria-label="Valor" value={value} onChange={e => onChange(parseFloat(e.target.value) || 0)} />
  ),
}));

beforeEach(() => { sucesso.mockReset(); erro.mockReset(); post.mockReset(); post.mockResolvedValue({}); });
afterEach(cleanup);

const contas = [
  { id: 'c1', nome: 'Santander', saldoAtual: 1000, ativa: true },
  { id: 'c2', nome: 'Nubank', saldoAtual: 50, ativa: true },
  { id: 'c3', nome: 'Antiga', saldoAtual: 5, ativa: false },
];

function montar() {
  const props = { contas, aoFechar: vi.fn(), aoTransferir: vi.fn() };
  render(<TransferirEntreContasModal {...props} />);
  return props;
}
function preencher() {
  fireEvent.change(screen.getByLabelText('De'), { target: { value: 'c1' } });
  fireEvent.change(screen.getByLabelText('Para'), { target: { value: 'c2' } });
  fireEvent.change(screen.getByLabelText('Valor'), { target: { value: '200' } });
}

describe('TransferirEntreContasModal', () => {
  it('lista só contas ativas e tira a conta de origem das opções de destino', () => {
    montar();
    expect(screen.queryByText(/Antiga/)).toBeNull();
    fireEvent.change(screen.getByLabelText('De'), { target: { value: 'c1' } });
    const opcoesPara = Array.from((screen.getByLabelText('Para') as HTMLSelectElement).options).map(o => o.textContent);
    expect(opcoesPara.some(t => t?.includes('Santander'))).toBe(false);
    expect(opcoesPara.some(t => t?.includes('Nubank'))).toBe(true);
  });

  it('a data começa em hoje e não aceita dia futuro', () => {
    montar();
    const campo = screen.getByLabelText('Data da transferência') as HTMLInputElement;
    expect(campo.value).toBe(dataLocalISO());
    expect(campo.max).toBe(dataLocalISO());
  });

  it('transfere mandando a data escolhida e avisa a tela', async () => {
    const p = montar();
    preencher();
    fireEvent.change(screen.getByLabelText('Data da transferência'), { target: { value: '2026-12-20' } });
    fireEvent.change(screen.getByLabelText(/Observação/), { target: { value: 'repasse' } });
    fireEvent.click(screen.getByText('Transferir', { selector: 'button.btn-primary' }));
    await waitFor(() => expect(p.aoTransferir).toHaveBeenCalled());
    expect(post).toHaveBeenCalledWith('/api/financeiro/contas/transferencia', {
      contaOrigemId: 'c1', contaDestinoId: 'c2', valor: 200, registrar: true, observacao: 'repasse', data: '2026-12-20',
    });
    expect(sucesso).toHaveBeenCalledWith('Transferência realizada!');
  });

  it('sem registrar não pede a data nem manda data', async () => {
    const p = montar();
    preencher();
    fireEvent.click(screen.getByRole('checkbox'));
    expect(screen.queryByLabelText('Data da transferência')).toBeNull();
    expect(screen.getByText(/Sem registro/)).toBeTruthy();
    fireEvent.click(screen.getByText('Transferir', { selector: 'button.btn-primary' }));
    await waitFor(() => expect(p.aoTransferir).toHaveBeenCalled());
    expect(post.mock.calls[0][1]).toMatchObject({ registrar: false, data: null });
  });

  it('formulário incompleto mostra o erro e não chama o servidor', () => {
    montar();
    fireEvent.click(screen.getByText('Transferir', { selector: 'button.btn-primary' }));
    expect(erro).toHaveBeenCalledWith('Escolha as duas contas.');
    expect(post).not.toHaveBeenCalled();
  });

  it('data no futuro é barrada', () => {
    montar();
    preencher();
    const amanha = dataLocalISO(new Date(Date.now() + 2 * 86400000));
    fireEvent.change(screen.getByLabelText('Data da transferência'), { target: { value: amanha } });
    fireEvent.click(screen.getByText('Transferir', { selector: 'button.btn-primary' }));
    expect(erro).toHaveBeenCalledWith('A data da transferência não pode ser no futuro.');
    expect(post).not.toHaveBeenCalled();
  });

  it('se o servidor recusar, mostra o erro e não fecha', async () => {
    post.mockRejectedValue(new Error('Valor deve ser maior que zero.'));
    const p = montar();
    preencher();
    fireEvent.click(screen.getByText('Transferir', { selector: 'button.btn-primary' }));
    await waitFor(() => expect(erro).toHaveBeenCalledWith('Valor deve ser maior que zero.'));
    expect(p.aoTransferir).not.toHaveBeenCalled();
  });

  it('Cancelar e fechar chamam aoFechar', () => {
    const p = montar();
    fireEvent.click(screen.getByText('Cancelar'));
    fireEvent.click(screen.getByLabelText('Fechar'));
    expect(p.aoFechar).toHaveBeenCalledTimes(2);
  });
});
