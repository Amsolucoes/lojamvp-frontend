// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NovoLancamentoSheet } from './NovoLancamentoSheet';

vi.mock('../TransferirEntreContasModal', () => ({
  TransferirEntreContasModal: ({ contas, aoFechar, aoTransferir }: { contas: { id: string }[]; aoFechar: () => void; aoTransferir: () => void }) => (
    <div role="dialog" aria-label="Transferir" data-contas={contas.map(c => c.id).join(',')}>
      <button onClick={aoFechar}>fechar-transf</button><button onClick={aoTransferir}>concluir-transf</button>
    </div>
  ),
}));
const get = vi.fn();
const post = vi.fn();
const sucesso = vi.fn();
const erro = vi.fn();
vi.mock('../../../services/api', () => ({ api: { get: (...a: unknown[]) => get(...a), post: (...a: unknown[]) => post(...a) } }));
vi.mock('../../../context/ToastContext', () => ({ useToast: () => ({ sucesso: (m: string) => sucesso(m), erro: (m: string) => erro(m) }) }));

const CONTAS = [{ id: 'c1', nome: 'Nubank', ativa: true }, { id: 'c2', nome: 'Velha', ativa: false }, { id: 'c3', nome: 'Caixa', ativa: true }];
const CATS = [
  { id: 'k1', nome: 'Casa', tipo: 'pagar', icone: '🏠' }, { id: 'k2', nome: 'Vendas', tipo: 'receber', icone: null }, { id: 'k3', nome: 'Empréstimo', tipo: 'ambos', icone: '🤝' },
];
const aoFechar = vi.fn();
const aoCriar = vi.fn();
const fluxo = async () => { await act(async () => { for (let i = 0; i < 4; i++) await Promise.resolve(); }); };
const montar = async (tipo: 'pagar' | 'receber' = 'pagar') => { render(<NovoLancamentoSheet tipoInicial={tipo} onFechar={aoFechar} onCriado={aoCriar} />); await fluxo(); };
const tecla = (t: string) => fireEvent.click(screen.getByLabelText(t));
const digitarValor = (...ts: string[]) => { fireEvent.click(screen.getByLabelText(/^Valor/)); ts.forEach(tecla); tecla('Confirmar'); };
const lancar = async () => { await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Lançar' })); await Promise.resolve(); await Promise.resolve(); }); };
const preencher = (desc = 'Luz') => { fireEvent.change(screen.getByLabelText('Descrição'), { target: { value: desc } }); };

beforeEach(() => {
  get.mockReset(); post.mockReset(); sucesso.mockReset(); erro.mockReset(); aoFechar.mockReset(); aoCriar.mockReset();
  get.mockImplementation((url: string) => Promise.resolve(url.includes('contas') ? CONTAS : CATS));
  post.mockResolvedValue({});
  vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date(2026, 11, 29, 10));
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('NovoLancamentoSheet', () => {
  it('abre com a primeira conta ativa, a data de hoje e só categorias de despesa', async () => {
    await montar();
    expect((screen.getByLabelText('Conta') as HTMLSelectElement).value).toBe('c1');
    expect(screen.queryByText('Velha')).toBeNull();
    expect((screen.getByLabelText('Data') as HTMLInputElement).value).toBe('2026-12-29');
    expect(screen.getByText('🏠 Casa')).toBeTruthy();
    expect(screen.getByText('🤝 Empréstimo')).toBeTruthy();
    expect(screen.queryByText('Vendas')).toBeNull();
  });

  it('lança uma despesa única', async () => {
    await montar();
    digitarValor('1', '2', '0');
    preencher('Conta de luz');
    fireEvent.change(screen.getByLabelText('Categoria'), { target: { value: 'k1' } });
    await lancar();
    expect(post).toHaveBeenCalledWith('/api/financeiro/lancamentos/avulso', expect.objectContaining({
      tipo: 'pagar', descricao: 'Conta de luz', valor: 120, categoriaId: 'k1', contaBancariaId: 'c1', vencimento: '2026-12-29', jaPago: false, avisar: true,
    }));
    expect(sucesso).toHaveBeenCalledWith('Despesa lançada!');
    expect(aoCriar).toHaveBeenCalled();
  });

  it('receita: categorias de receita, categoria opcional, mensagem própria', async () => {
    await montar('receber');
    expect(screen.getByText('Vendas')).toBeTruthy();
    expect(screen.queryByText('🏠 Casa')).toBeNull();
    digitarValor('5', '0');
    preencher('Venda');
    await lancar();
    expect(post.mock.calls[0][1]).toMatchObject({ tipo: 'receber', categoriaId: null, valor: 50 });
    expect(sucesso).toHaveBeenCalledWith('Receita lançada!');
  });

  it('trocar de despesa para receita limpa a categoria escolhida', async () => {
    await montar();
    fireEvent.change(screen.getByLabelText('Categoria'), { target: { value: 'k1' } });
    fireEvent.click(screen.getByRole('tab', { name: 'Receita' }));
    expect((screen.getByLabelText(/Categoria/) as HTMLSelectElement).value).toBe('');
    fireEvent.click(screen.getByRole('tab', { name: 'Despesa' }));
    expect(screen.getByLabelText('Categoria')).toBeTruthy();
  });

  it('parcelada mostra o valor da parcela e quantas são', async () => {
    await montar();
    fireEvent.click(screen.getByRole('tab', { name: 'Parcelada' }));
    expect(screen.getByLabelText('Valor de cada parcela')).toBeTruthy();
    digitarValor('9', '0');
    preencher('TV');
    fireEvent.change(screen.getByLabelText('Categoria'), { target: { value: 'k1' } });
    fireEvent.change(screen.getByLabelText('Quantas parcelas'), { target: { value: '6' } });
    fireEvent.change(screen.getByLabelText('Vencimento da 1ª parcela'), { target: { value: '2027-01-10' } });
    await lancar();
    expect(post).toHaveBeenCalledWith('/api/financeiro/lancamentos/parcelado', expect.objectContaining({ valorParcela: 90, totalParcelas: 6, primeiroVencimento: '2027-01-10' }));
  });

  it('fixa pede o dia do vencimento', async () => {
    await montar();
    fireEvent.click(screen.getByRole('tab', { name: 'Fixa' }));
    expect(screen.queryByLabelText('Data')).toBeNull();
    fireEvent.change(screen.getByLabelText('Dia do vencimento'), { target: { value: '5' } });
    digitarValor('8', '0');
    preencher('Internet');
    fireEvent.change(screen.getByLabelText('Categoria'), { target: { value: 'k1' } });
    await lancar();
    expect(post).toHaveBeenCalledWith('/api/financeiro/fixos', expect.objectContaining({ diaVencimento: 5, valor: 80 }));
  });

  it('já paga mostra a forma de pagamento e manda junto', async () => {
    await montar();
    digitarValor('1', '0');
    preencher();
    fireEvent.change(screen.getByLabelText('Categoria'), { target: { value: 'k1' } });
    fireEvent.click(screen.getByLabelText('Já está paga'));
    fireEvent.change(screen.getByLabelText('Forma de pagamento (opcional)'), { target: { value: 'pix' } });
    fireEvent.change(screen.getByLabelText('Observação (opcional)'), { target: { value: 'sem juros' } });
    await lancar();
    expect(post.mock.calls[0][1]).toMatchObject({ jaPago: true, formaPagamento: 'pix', observacao: 'sem juros' });
  });

  it('em receita o texto é "Já foi recebida"', async () => {
    await montar('receber');
    expect(screen.getByLabelText('Já foi recebida')).toBeTruthy();
  });

  it('mostra o que falta preencher e não envia', async () => {
    await montar();
    await lancar();
    expect(screen.getByRole('alert').textContent).toBe('Informe o valor.');
    digitarValor('1');
    await lancar();
    expect(screen.getByRole('alert').textContent).toBe('Escreva uma descrição.');
    preencher();
    expect(screen.queryByRole('alert')).toBeNull();
    await lancar();
    expect(screen.getByRole('alert').textContent).toBe('Escolha a categoria.');
    expect(post).not.toHaveBeenCalled();
  });

  it('se o servidor recusar, mostra o erro e mantém a janela', async () => {
    post.mockRejectedValue(new Error('Conta inválida'));
    await montar();
    digitarValor('1');
    preencher();
    fireEvent.change(screen.getByLabelText('Categoria'), { target: { value: 'k1' } });
    await lancar();
    expect(erro).toHaveBeenCalledWith('Conta inválida');
    expect(aoCriar).not.toHaveBeenCalled();
  });

  it('sem contas cadastradas avisa na lista e ao tentar salvar', async () => {
    get.mockImplementation((url: string) => Promise.resolve(url.includes('contas') ? [] : CATS));
    await montar('receber');
    expect(screen.getByText('Nenhuma conta cadastrada')).toBeTruthy();
    digitarValor('1');
    preencher();
    await lancar();
    expect(screen.getByRole('alert').textContent).toBe('Escolha a conta.');
  });

  it('se contas e categorias falharem, a janela continua funcionando', async () => {
    get.mockRejectedValue(new Error('x'));
    await montar();
    expect(screen.getByLabelText('Conta')).toBeTruthy();
  });

  it('fechar não envia nada', async () => {
    await montar();
    fireEvent.click(screen.getByLabelText('Fechar'));
    expect(aoFechar).toHaveBeenCalled();
    expect(post).not.toHaveBeenCalled();
  });

  it('ao sair da tela não atualiza mais nada', async () => {
    const r = render(<NovoLancamentoSheet tipoInicial="pagar" onFechar={aoFechar} onCriado={aoCriar} />);
    r.unmount();
    await fluxo();
    expect(get).toHaveBeenCalled();
  });

  it('a aba Transferência abre a transferência entre contas e, ao concluir, avisa a tela', async () => {
    await montar();
    fireEvent.click(screen.getByRole('tab', { name: 'Transferência' }));
    expect(screen.getByRole('dialog', { name: 'Transferir' }).getAttribute('data-contas')).toBe('c1,c3');
    fireEvent.click(screen.getByText('fechar-transf'));
    expect(screen.getByRole('dialog', { name: 'Novo lançamento' })).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Transferência' }));
    fireEvent.click(screen.getByText('concluir-transf'));
    expect(aoCriar).toHaveBeenCalledTimes(1);
  });
});
