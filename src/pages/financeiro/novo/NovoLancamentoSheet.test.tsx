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
const lancar = async () => { await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Salvar' })); await Promise.resolve(); await Promise.resolve(); }); };
const previsto = () => fireEvent.click(screen.getByRole('button', { name: 'Previsto' }));
const preencher = (desc = 'Luz') => { fireEvent.change(screen.getByLabelText('Descrição'), { target: { value: desc } }); };

beforeEach(() => {
  get.mockReset(); post.mockReset(); sucesso.mockReset(); erro.mockReset(); aoFechar.mockReset(); aoCriar.mockReset();
  get.mockImplementation((url: string) => (url.endsWith('/tags') ? Promise.resolve(['casa', 'viagem']) : Promise.resolve(url.includes('contas') ? CONTAS : CATS)));
  post.mockResolvedValue({});
  vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date(2026, 11, 29, 10));
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

const mudarData = (iso: string) => fireEvent.change(screen.getByLabelText('Data'), { target: { value: iso } });
const categoria = () => fireEvent.change(screen.getByLabelText('Categoria'), { target: { value: 'k1' } });

// "Hoje" nestes testes é 29/12/2026: ontem, hoje e amanhã nas três formas de lançar, pagas ou previstas.
describe('NovoLancamentoSheet — datas passada, de hoje e futura', () => {
  const ONTEM = '2026-12-28'; const HOJE = '2026-12-29'; const AMANHA = '2026-12-30';

  it.each([['ontem', ONTEM], ['hoje', HOJE]])('despesa já paga com data de %s manda exatamente essa data e jaPago', async (_n, dia) => {
    await montar(); digitarValor('1', '8'); preencher('Mensalidade de seguro'); categoria(); mudarData(dia);
    await lancar();
    expect(post).toHaveBeenCalledWith('/api/financeiro/lancamentos/avulso', expect.objectContaining({ tipo: 'pagar', vencimento: dia, jaPago: true, valor: 18 }));
  });

  it('despesa já paga com data futura é barrada na tela e nada é enviado', async () => {
    await montar(); digitarValor('1', '8'); preencher('Seguro'); categoria(); mudarData(AMANHA);
    await lancar();
    expect(post).not.toHaveBeenCalled();
    expect(screen.getByText('Uma conta com data futura ainda não pode estar paga.')).toBeTruthy();
  });

  it.each([['ontem', ONTEM], ['hoje', HOJE], ['amanhã', AMANHA]])('despesa prevista com data de %s é aceita e vai como não paga', async (_n, dia) => {
    await montar(); previsto(); digitarValor('1', '8'); preencher('Seguro'); categoria(); mudarData(dia);
    await lancar();
    expect(post).toHaveBeenCalledWith('/api/financeiro/lancamentos/avulso', expect.objectContaining({ vencimento: dia, jaPago: false }));
  });

  it.each([['ontem', ONTEM], ['hoje', HOJE]])('receita já recebida com data de %s manda a data informada', async (_n, dia) => {
    await montar('receber'); digitarValor('5', '0'); preencher('Venda'); mudarData(dia);
    await lancar();
    expect(post).toHaveBeenCalledWith('/api/financeiro/lancamentos/avulso', expect.objectContaining({ tipo: 'receber', vencimento: dia, jaPago: true }));
  });

  it('receita já recebida com data futura é barrada; prevista com data futura passa', async () => {
    await montar('receber'); digitarValor('5', '0'); preencher('Venda'); mudarData(AMANHA);
    await lancar();
    expect(post).not.toHaveBeenCalled();
    previsto();
    await lancar();
    expect(post).toHaveBeenCalledWith('/api/financeiro/lancamentos/avulso', expect.objectContaining({ tipo: 'receber', vencimento: AMANHA, jaPago: false }));
  });

  it('parcelada (só existe como conta prevista) manda o 1º vencimento informado: passado, de hoje ou futuro', async () => {
    for (const dia of [ONTEM, HOJE, AMANHA]) {
      post.mockClear(); cleanup();
      await montar(); previsto();
      fireEvent.click(screen.getByRole('button', { name: 'Parcelada' }));
      digitarValor('9', '0'); preencher('TV'); categoria();
      fireEvent.change(screen.getByLabelText('1º vencimento'), { target: { value: dia } });
      fireEvent.change(screen.getByLabelText('Número de parcelas'), { target: { value: '3' } });
      await lancar();
      expect(post).toHaveBeenCalledWith('/api/financeiro/lancamentos/parcelado', expect.objectContaining({ primeiroVencimento: dia, totalParcelas: 3, valorParcela: 90, jaPago: false }));
    }
  });

  it('fixa (também prevista) manda o dia do vencimento', async () => {
    await montar(); previsto();
    fireEvent.click(screen.getByRole('button', { name: 'Fixa' }));
    digitarValor('2', '0'); preencher('Internet'); categoria();
    fireEvent.change(screen.getByLabelText('Dia do vencimento'), { target: { value: '28' } });
    await lancar();
    expect(post).toHaveBeenCalledWith('/api/financeiro/fixos', expect.objectContaining({ diaVencimento: 28, valor: 20, jaPago: false }));
  });

  it('à noite (23h30) "hoje" ainda é o dia local, não o do relógio universal', async () => {
    vi.setSystemTime(new Date(2026, 11, 29, 23, 30));
    await montar();
    expect((screen.getByLabelText('Data') as HTMLInputElement).value).toBe('2026-12-29');
    digitarValor('1', '8'); preencher('Seguro'); categoria();
    await lancar();
    expect(post).toHaveBeenCalledWith('/api/financeiro/lancamentos/avulso', expect.objectContaining({ vencimento: '2026-12-29', jaPago: true }));
  });
});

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
    previsto();
    await lancar();
    expect(post).toHaveBeenCalledWith('/api/financeiro/lancamentos/avulso', expect.objectContaining({
      tipo: 'pagar', descricao: 'Conta de luz', valor: 120, categoriaId: 'k1', contaBancariaId: 'c1', vencimento: '2026-12-29', jaPago: false, avisar: true, tags: [],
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

  it('a janela fica vermelho claro na despesa e verde claro na receita', async () => {
    await montar();
    const janela = screen.getByRole('dialog', { name: 'Novo lançamento' });
    expect(janela.className).toContain('fn-tom-pagar');
    expect(janela.className).not.toContain('fn-tom-receber');
    fireEvent.click(screen.getByRole('tab', { name: 'Receita' }));
    expect(janela.className).toContain('fn-tom-receber');
    expect(janela.className).not.toContain('fn-tom-pagar');
    fireEvent.click(screen.getByRole('tab', { name: 'Despesa' }));
    expect(janela.className).toContain('fn-tom-pagar');
  });

  it('abrindo já como receita, a janela começa verde', async () => {
    await montar('receber');
    expect(screen.getByRole('dialog', { name: 'Novo lançamento' }).className).toContain('fn-tom-receber');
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
    previsto();
    fireEvent.click(screen.getByRole('button', { name: 'Parcelada' }));
    expect(screen.getByLabelText('Valor da parcela')).toBeTruthy();
    digitarValor('9', '0');
    preencher('TV');
    fireEvent.change(screen.getByLabelText('Categoria'), { target: { value: 'k1' } });
    fireEvent.change(screen.getByLabelText('Número de parcelas'), { target: { value: '6' } });
    fireEvent.change(screen.getByLabelText('1º vencimento'), { target: { value: '2027-01-10' } });
    await lancar();
    expect(post).toHaveBeenCalledWith('/api/financeiro/lancamentos/parcelado', expect.objectContaining({ valorParcela: 90, totalParcelas: 6, primeiroVencimento: '2027-01-10' }));
  });

  it('fixa pede o dia do vencimento', async () => {
    await montar();
    previsto();
    fireEvent.click(screen.getByRole('button', { name: 'Fixa' }));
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
    expect(screen.getByRole('button', { name: 'Já aconteceu' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.change(screen.getByLabelText(/Forma de pagamento/), { target: { value: 'pix' } });
    fireEvent.change(screen.getByLabelText(/Observação/), { target: { value: 'sem juros' } });
    await lancar();
    expect(post.mock.calls[0][1]).toMatchObject({ jaPago: true, formaPagamento: 'pix', observacao: 'sem juros' });
  });

  it('Previsto mostra a repetição e o aviso por e-mail; Já aconteceu esconde e volta para única', async () => {
    await montar();
    expect(screen.queryByText('Repetição')).toBeNull();
    previsto();
    expect(screen.getByText('Repetição')).toBeTruthy();
    expect((screen.getByLabelText('Avisar por e-mail') as HTMLInputElement).checked).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Fixa' }));
    expect(screen.getByLabelText('Dia do vencimento')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Já aconteceu' }));
    expect(screen.queryByText('Repetição')).toBeNull();
    expect(screen.getByLabelText('Data')).toBeTruthy();
  });

  it('desmarcar o aviso manda avisar falso', async () => {
    await montar();
    digitarValor('1');
    preencher();
    fireEvent.change(screen.getByLabelText('Categoria'), { target: { value: 'k1' } });
    previsto();
    fireEvent.click(screen.getByLabelText('Avisar por e-mail'));
    await lancar();
    expect(post.mock.calls[0][1]).toMatchObject({ jaPago: false, avisar: false });
  });

  it('tags: aparece com as já usadas, adiciona digitando e pelas sugestões, remove e manda no envio', async () => {
    await montar();
    expect(screen.getByText('Já usadas:')).toBeTruthy();
    fireEvent.click(screen.getByText('#casa'));
    fireEvent.change(screen.getByLabelText(/^Tags/), { target: { value: 'Reforma, obra' } });
    fireEvent.click(screen.getByLabelText('Adicionar tag'));
    fireEvent.click(screen.getByLabelText('Remover a tag obra'));
    digitarValor('1');
    preencher();
    fireEvent.change(screen.getByLabelText('Categoria'), { target: { value: 'k1' } });
    await lancar();
    expect(post.mock.calls[0][1]).toMatchObject({ tags: ['casa', 'reforma'] });
  });

  it('sem suporte a tags no servidor, o campo não aparece', async () => {
    get.mockImplementation((url: string) => (url.endsWith('/tags') ? Promise.reject(new Error('404')) : Promise.resolve(url.includes('contas') ? CONTAS : CATS)));
    await montar();
    expect(screen.queryByLabelText(/^Tags/)).toBeNull();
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

  it('cancelar não envia nada', async () => {
    await montar();
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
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
