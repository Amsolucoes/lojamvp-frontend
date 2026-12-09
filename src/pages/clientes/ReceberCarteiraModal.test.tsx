// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ReceberCarteiraModal } from './ReceberCarteiraModal';
import type { CompraEmAberto } from '../../utils/carteiraReceber';

afterEach(cleanup);

const compras: CompraEmAberto[] = [
  { vendaId: 'a', data: '2026-11-01T12:00:00Z', valor: 100, emAberto: 100 },
  { vendaId: 'b', data: '2026-11-10T12:00:00Z', valor: 50, emAberto: 30 },
  { vendaId: 'c', data: '2026-11-20T12:00:00Z', valor: 70, emAberto: 70 },
];

function abrir(extra: Partial<Parameters<typeof ReceberCarteiraModal>[0]> = {}) {
  const onConfirmar = vi.fn();
  const onCancelar = vi.fn();
  const r = render(<ReceberCarteiraModal nomeCliente="Maria" saldo={200} emAberto={compras} temContas={false} contas={[]}
    salvando={false} onConfirmar={onConfirmar} onCancelar={onCancelar} {...extra} />);
  return { ...r, onConfirmar, onCancelar };
}

const caixinhas = () => screen.getAllByRole('checkbox') as HTMLInputElement[];
const campoValor = () => screen.getByPlaceholderText('0,00') as HTMLInputElement;
const botaoConfirmar = () => screen.getByText('Confirmar recebimento') as HTMLButtonElement;
const digitar = (centavos: string) => fireEvent.change(campoValor(), { target: { value: centavos } });

describe('ReceberCarteiraModal', () => {
  it('lista as compras em aberto com data, valor da compra e quanto falta', () => {
    abrir();
    const lista = screen.getByTestId('lista-compras');
    expect(caixinhas()).toHaveLength(3);
    expect(within(lista).getByText(/01\/11\/2026/)).toBeTruthy();
    expect(within(lista).getByText(/compra de R\$\s?50,00/)).toBeTruthy();
    expect(within(lista).getByText(/falta R\$\s?30,00/)).toBeTruthy();
    expect(caixinhas().every(c => !c.checked)).toBe(true);
  });

  it('sem marcar nada funciona como sempre: valor = saldo e o pedido não leva vendasIds', () => {
    const { onConfirmar } = abrir();
    expect(campoValor().value).toContain('200,00');
    fireEvent.click(botaoConfirmar());
    const pedido = onConfirmar.mock.calls[0][0];
    expect(pedido.valor).toBe(200);
    expect(pedido.formaPagamento).toBe('pix');
    expect('vendasIds' in pedido).toBe(false);
  });

  it('marcar compras sugere a soma do que falta nelas e manda só as marcadas', () => {
    const { onConfirmar } = abrir();
    fireEvent.click(caixinhas()[2]);   // c = 70
    fireEvent.click(caixinhas()[1]);   // b = 30
    expect(campoValor().value).toContain('100,00');
    expect(screen.getByText(/2 marcada\(s\)/)).toBeTruthy();

    fireEvent.click(botaoConfirmar());
    expect(onConfirmar.mock.calls[0][0]).toMatchObject({ valor: 100, vendasIds: ['b', 'c'] });   // a mais antiga (a) não vai
  });

  it('desmarcar atualiza o valor e, sem nenhuma marcada, volta ao saldo', () => {
    abrir();
    fireEvent.click(caixinhas()[0]);
    expect(campoValor().value).toContain('100,00');
    fireEvent.click(caixinhas()[0]);
    expect(campoValor().value).toContain('200,00');
    expect(screen.queryByText(/marcada\(s\)/)).toBeNull();
  });

  it('"limpar seleção" desmarca tudo e volta ao saldo', () => {
    abrir();
    fireEvent.click(caixinhas()[0]);
    fireEvent.click(caixinhas()[1]);
    fireEvent.click(screen.getByText('limpar seleção'));
    expect(caixinhas().every(c => !c.checked)).toBe(true);
    expect(campoValor().value).toContain('200,00');
  });

  it('dá para pagar só uma parte de uma compra marcada', () => {
    const { onConfirmar } = abrir();
    fireEvent.click(caixinhas()[0]);
    digitar('4000');   // R$ 40,00
    expect(botaoConfirmar().disabled).toBe(false);
    fireEvent.click(botaoConfirmar());
    expect(onConfirmar.mock.calls[0][0]).toMatchObject({ valor: 40, vendasIds: ['a'] });
  });

  it('valor acima do que falta nas marcadas mostra o aviso e trava a confirmação', () => {
    const { onConfirmar } = abrir();
    fireEvent.click(caixinhas()[1]);   // falta 30
    digitar('3001');
    expect(screen.getByRole('alert').textContent).toContain('Maior que o que falta nas compras marcadas');
    expect(botaoConfirmar().disabled).toBe(true);
    fireEvent.click(botaoConfirmar());
    expect(onConfirmar).not.toHaveBeenCalled();
  });

  it('valor acima do saldo avisa e trava; valor zero trava sem aviso', () => {
    abrir();
    digitar('20001');
    expect(screen.getByRole('alert').textContent).toBe('Maior que o saldo devedor.');
    expect(botaoConfirmar().disabled).toBe(true);
    digitar('');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(botaoConfirmar().disabled).toBe(true);
  });

  it('cliente sem compras listadas (dados antigos) não mostra a lista e recebe como sempre', () => {
    const { onConfirmar } = abrir({ emAberto: [] });
    expect(screen.queryByTestId('lista-compras')).toBeNull();
    fireEvent.click(botaoConfirmar());
    expect(onConfirmar.mock.calls[0][0].valor).toBe(200);
  });

  it('leva forma, data, observação e conta bancária no pedido', () => {
    const { onConfirmar } = abrir({ temContas: true, contas: [{ id: 'cc1', nome: 'Nubank' }] });
    fireEvent.change(screen.getByLabelText('Forma de pagamento'), { target: { value: 'dinheiro' } });
    fireEvent.change(screen.getByLabelText('Data do recebimento'), { target: { value: '2026-12-01' } });
    fireEvent.change(screen.getByLabelText('Observação (opcional)'), { target: { value: ' acerto ' } });
    fireEvent.change(screen.getByLabelText('Conta bancária (opcional)'), { target: { value: 'cc1' } });
    fireEvent.click(botaoConfirmar());
    expect(onConfirmar.mock.calls[0][0]).toEqual({
      valor: 200, formaPagamento: 'dinheiro', data: '2026-12-01', observacao: 'acerto', contaBancariaId: 'cc1',
    });
  });

  it('conta bancária só aparece com Financeiro e contas cadastradas', () => {
    abrir({ temContas: true, contas: [] });
    expect(screen.queryByLabelText('Conta bancária (opcional)')).toBeNull();
  });

  it('salvando trava o botão; cancelar e clicar fora fecham', () => {
    const { onCancelar, container } = abrir({ salvando: true });
    expect(screen.getByText('Salvando...')).toBeTruthy();
    expect((screen.getByText('Salvando...') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByText('Cancelar'));
    fireEvent.click(container.querySelector('.modal-overlay') as HTMLElement);
    fireEvent.click(container.querySelector('.modal') as HTMLElement);   // clique dentro não fecha
    expect(onCancelar).toHaveBeenCalledTimes(2);
  });
});
