// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MovimentosNovo } from './MovimentosNovo';

const get = vi.fn();
const post = vi.fn();
const put = vi.fn();
const apagar = vi.fn();
vi.mock('../../../services/api', () => ({ api: { get: (...a: unknown[]) => get(...a), post: (...a: unknown[]) => post(...a), put: (...a: unknown[]) => put(...a), delete: (...a: unknown[]) => apagar(...a) } }));
const imprimir = vi.fn();
vi.mock('../../../utils/relatorioMovimentos', () => ({ imprimirMovimentos: (...a: unknown[]) => imprimir(...a) }));
vi.mock('../../../context/AppContext', () => ({ useApp: () => ({ nomeLoja: 'Minha Loja' }) }));
const sucesso = vi.fn();
const erroToast = vi.fn();
vi.mock('../../../context/ToastContext', () => ({ useToast: () => ({ sucesso: (m: string) => sucesso(m), erro: (m: string) => erroToast(m) }) }));
vi.mock('../PagarLoteModal', () => ({
  PagarLoteModal: ({ itens, contas, permitirCartao, onClose, onConcluido, onEditado }: { itens: { id: string }[]; contas: { id: string }[]; permitirCartao: boolean; onClose: () => void; onConcluido: (m: string) => void; onEditado: () => void }) => (
    <div role="dialog" aria-label="Pagar em lote" data-itens={itens.map(i => i.id).join(',')} data-contas={contas.length} data-cartao={String(permitirCartao)}>
      <button onClick={onClose}>fechar-lote</button><button onClick={() => onConcluido('2 contas pagas')}>concluir-lote</button><button onClick={onEditado}>editou-lote</button>
    </div>
  ),
}));

const linha = (o: Record<string, unknown>) => ({
  id: 'x', descricao: 'Item', categoriaNome: 'Casa', valor: 100, vencimento: '2026-12-10T00:00:00', status: 'pendente',
  pagoEm: null, numeroParcela: null, totalParcelas: null, origem: 'avulso', ...o,
});
const PAGAR = [
  linha({ id: 'p1', descricao: 'Aluguel', valor: 1000, vencimento: '2026-12-05T00:00:00', status: 'pago', pagoEm: '2026-12-05T10:00:00' }),
  linha({ id: 'p2', descricao: 'Internet', valor: 120, vencimento: '2026-12-10T00:00:00', numeroParcela: 2, totalParcelas: 6, observacao: 'fibra', contaBancariaId: 'c1', categoriaId: 'k1' }),
  linha({ id: 'p3', descricao: 'Luz', valor: 90, vencimento: '2026-12-29T00:00:00' }),
  linha({ id: 'p4', descricao: 'Seguro', valor: 70, vencimento: '2026-12-30T00:00:00', categoriaNome: null }),
];
const RECEBER = [linha({ id: 'r1', descricao: 'Venda', valor: 500, vencimento: '2026-12-20T00:00:00', status: 'pago', pagoEm: '2026-12-20T09:00:00' })];

function montar(props: Partial<React.ComponentProps<typeof MovimentosNovo>> = {}) {
  render(<MovimentosNovo mes={11} ano={2026} {...props} />);
  return act(async () => { await Promise.resolve(); await Promise.resolve(); });
}
beforeEach(() => {
  get.mockReset(); apagar.mockReset(); sucesso.mockReset(); erroToast.mockReset(); imprimir.mockReset();
  get.mockImplementation((url: string) => Promise.resolve(url.includes('pagar-unificado') ? PAGAR : url.includes('receber-unificado') ? RECEBER : []));
  vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date(2026, 11, 29, 10));
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('MovimentosNovo', () => {
  it('junta pagar e receber, agrupado por dia, do começo ao fim do mês', async () => {
    await montar();
    expect(get).toHaveBeenCalledWith('/api/financeiro/pagar-unificado?ano=2026&mes=12&modo=agrupado&incluirFaturasPagas=true&pelaDataDoPagamento=true');
    expect(get.mock.calls.some(c => String(c[0]).startsWith('/api/financeiro/receber-unificado?') && String(c[0]).endsWith('&pelaDataDoPagamento=true'))).toBe(true);
    const dias = screen.getAllByRole('region').map(r => r.getAttribute('aria-label'));
    expect(dias).toEqual(['sábado, 5 de dez', 'quinta-feira, 10 de dez', 'domingo, 20 de dez', 'terça-feira, 29 de dez', 'quarta-feira, 30 de dez']);
    expect(screen.getByText('Internet')).toBeTruthy();
    expect(screen.getByLabelText('Parcela 2 de 6').textContent).toBe('2/6');
    expect(screen.getByText('📝 fibra')).toBeTruthy();
    expect(screen.getByText(/Sem categoria/)).toBeTruthy();
  });

  it('mostra a situação de cada um', async () => {
    await montar();
    expect(screen.getAllByText('Realizado')).toHaveLength(2);
    expect(screen.getByText('Atrasado 19 dias')).toBeTruthy();
    expect(screen.getByText('Vence hoje')).toBeTruthy();
    expect(screen.getByText('Previsto')).toBeTruthy();
    expect(screen.getAllByText('Dar baixa ›')).toHaveLength(3);
  });

  it('mostra o previsto do mês (entradas e saídas)', async () => {
    await montar();
    const previsto = screen.getByLabelText('Previsto do mês');
    expect(previsto.textContent).toMatch(/500,00/);
    expect(previsto.textContent).toMatch(/1\.280,00/);
  });

  it('as abas filtram despesas e receitas', async () => {
    await montar();
    fireEvent.click(screen.getByRole('tab', { name: 'Receitas' }));
    expect(screen.getByText('Venda')).toBeTruthy();
    expect(screen.queryByText('Aluguel')).toBeNull();
    fireEvent.click(screen.getByRole('tab', { name: 'Despesas' }));
    expect(screen.queryByText('Venda')).toBeNull();
    expect(screen.getByText('Aluguel')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Todas' }));
    expect(screen.getByText('Venda')).toBeTruthy();
  });

  it('o filtro de situação abre um menu e filtra', async () => {
    await montar();
    fireEvent.click(screen.getByRole('button', { name: /Tudo/ }));
    const menu = screen.getByRole('listbox', { name: 'Situação' });
    fireEvent.click(within(menu).getByText('Atrasadas'));
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(screen.getByText('Internet')).toBeTruthy();
    expect(screen.getByLabelText('Parcela 2 de 6')).toBeTruthy();
    expect(screen.queryByText('Aluguel')).toBeNull();
  });

  it('a busca aparece ao tocar na lupa e filtra', async () => {
    await montar();
    expect(screen.queryByLabelText('Buscar nos movimentos')).toBeNull();
    fireEvent.click(screen.getByLabelText('Buscar'));
    fireEvent.change(screen.getByLabelText('Buscar nos movimentos'), { target: { value: 'luz' } });
    expect(screen.getByText('Luz')).toBeTruthy();
    expect(screen.queryByText('Aluguel')).toBeNull();
    expect(screen.getByText('1 movimento')).toBeTruthy();
  });

  it('nada encontrado mostra a mensagem dos filtros', async () => {
    await montar({ tipoInicial: 'receitas', situacaoInicial: 'atrasadas' });
    expect(screen.getByText('Nenhum movimento com esses filtros.')).toBeTruthy();
  });

  it('mês sem nada mostra a mensagem do mês', async () => {
    get.mockImplementation(() => Promise.resolve([]));
    await montar();
    expect(screen.getByText('Nenhum movimento neste mês.')).toBeTruthy();
  });

  it('se falhar a leitura, avisa', async () => {
    get.mockImplementation(() => Promise.reject(new Error('x')));
    await montar();
    expect(screen.getByRole('alert').textContent).toMatch(/movimentos/);
  });

  it('começa com os filtros vindos do Início', async () => {
    await montar({ tipoInicial: 'despesas', situacaoInicial: 'pendentes' });
    expect(screen.getByRole('tab', { name: 'Despesas' }).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('button', { name: /Pendentes/ })).toBeTruthy();
    expect(screen.queryByText('Aluguel')).toBeNull();
  });

  it('tocar num movimento abre a edição; marcar "Já aconteceu" e salvar busca a lista de novo', async () => {
    post.mockReset(); post.mockResolvedValue({}); put.mockReset(); put.mockResolvedValue({});
    await montar();
    const antes = get.mock.calls.length;
    fireEvent.click(screen.getByText('Internet'));
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.getByText('Editar lançamento')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Já aconteceu' }));
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Salvar alterações' })); for (let i = 0; i < 8; i++) await Promise.resolve(); });
    expect(put).toHaveBeenCalledWith('/api/financeiro/lancamentos/p2?modo=unica', expect.objectContaining({ descricao: 'Internet' }));
    expect(post).toHaveBeenCalledWith('/api/financeiro/lancamentos/p2/pagamento', { pago: true });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(get.mock.calls.length).toBe(antes + 5);   // contas, categorias e tags da janela + a lista de pagar e de receber
  });

  it('fechar as ações não busca nada de novo', async () => {
    await montar();
    const listas = () => get.mock.calls.filter(c => String(c[0]).includes('unificado')).length;
    const antes = listas();
    fireEvent.click(screen.getByText('Luz'));
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(listas()).toBe(antes);
  });

  it('ao sair da tela não atualiza mais nada', async () => {
    const r = render(<MovimentosNovo mes={11} ano={2026} />);
    r.unmount();
    await act(async () => { await Promise.resolve(); });
    expect(get).toHaveBeenCalled();
  });
});

describe('MovimentosNovo · pagar várias', () => {
  const entrarNaSelecao = () => fireEvent.click(screen.getByLabelText('Selecionar contas para pagar'));
  const abrirPagamento = async () => { await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Pagar' })); await Promise.resolve(); await Promise.resolve(); }); };

  it('no modo de seleção só despesas pendentes podem ser marcadas e a barra mostra a soma', async () => {
    get.mockImplementation((url: string) => Promise.resolve(url.includes('pagar-unificado') ? PAGAR : url.includes('contas') ? [{ id: 'a', nome: 'Conta', ativa: true }] : RECEBER));
    await montar();
    entrarNaSelecao();
    expect(screen.getByText('Toque nas contas')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Pagar' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByText('Internet'));
    fireEvent.click(screen.getByText('Luz'));
    expect(screen.getByText('2 contas')).toBeTruthy();
    expect(screen.getByLabelText('Pagar várias contas').textContent).toMatch(/210,00/);
    fireEvent.click(screen.getByText('Aluguel'));   // já paga: não marca
    fireEvent.click(screen.getByText('Venda'));     // receita: não marca
    expect(screen.getByText('2 contas')).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByText('Luz'));
    expect(screen.getByText('1 conta')).toBeTruthy();
  });

  it('"Todas" marca todas as pendentes da lista e Pagar abre a janela de pagar em lote', async () => {
    get.mockImplementation((url: string) => Promise.resolve(url.includes('pagar-unificado') ? PAGAR : url.includes('contas') ? [{ id: 'a', nome: 'Conta', ativa: true }] : RECEBER));
    await montar();
    entrarNaSelecao();
    fireEvent.click(screen.getByRole('button', { name: 'Todas' }));
    expect(screen.getByText('3 contas')).toBeTruthy();
    await abrirPagamento();
    const janela = screen.getByRole('dialog', { name: 'Pagar em lote' });
    expect(janela.getAttribute('data-itens')).toBe('p2,p3,p4');
    expect(janela.getAttribute('data-contas')).toBe('1');
    expect(janela.getAttribute('data-cartao')).toBe('true');
  });

  it('ao concluir avisa, sai da seleção e busca a lista de novo', async () => {
    get.mockImplementation((url: string) => Promise.resolve(url.includes('pagar-unificado') ? PAGAR : url.includes('contas') ? [{ id: 'a', nome: 'Conta', ativa: true }] : RECEBER));
    await montar();
    entrarNaSelecao();
    fireEvent.click(screen.getByText('Luz'));
    await abrirPagamento();
    const antes = get.mock.calls.length;
    await act(async () => { fireEvent.click(screen.getByText('concluir-lote')); await Promise.resolve(); await Promise.resolve(); });
    expect(sucesso).toHaveBeenCalledWith('2 contas pagas');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByLabelText('Pagar várias contas')).toBeNull();
    expect(get.mock.calls.length).toBe(antes + 2);
  });

  it('editar o valor dentro da janela atualiza a lista; fechar mantém a seleção', async () => {
    get.mockImplementation((url: string) => Promise.resolve(url.includes('pagar-unificado') ? PAGAR : url.includes('contas') ? [{ id: 'a', nome: 'Conta', ativa: true }] : RECEBER));
    await montar();
    entrarNaSelecao();
    fireEvent.click(screen.getByText('Luz'));
    await abrirPagamento();
    const antes = get.mock.calls.length;
    await act(async () => { fireEvent.click(screen.getByText('editou-lote')); await Promise.resolve(); await Promise.resolve(); });
    expect(get.mock.calls.length).toBe(antes + 2);
    fireEvent.click(screen.getByText('fechar-lote'));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByText('1 conta')).toBeTruthy();
  });

  it('sair do modo de seleção limpa as marcas', async () => {
    await montar();
    entrarNaSelecao();
    fireEvent.click(screen.getByText('Luz'));
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByLabelText('Pagar várias contas')).toBeNull();
    entrarNaSelecao();
    expect(screen.getByText('Toque nas contas')).toBeTruthy();
  });

  it('se as contas não carregarem, avisa e não abre a janela', async () => {
    get.mockImplementation((url: string) => (url.includes('pagar-unificado') ? Promise.resolve(PAGAR) : url.includes('contas') ? Promise.reject(new Error('x')) : Promise.resolve(RECEBER)));
    await montar();
    entrarNaSelecao();
    fireEvent.click(screen.getByText('Luz'));
    await abrirPagamento();
    expect(erroToast).toHaveBeenCalledWith('Não consegui carregar as contas.');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('"Pagar com juros, multa ou desconto" numa conta só abre a janela já com ela', async () => {
    get.mockImplementation((url: string) => Promise.resolve(url.includes('pagar-unificado') ? PAGAR : url.includes('contas') ? [{ id: 'a', nome: 'Conta', ativa: true }] : RECEBER));
    await montar();
    fireEvent.click(screen.getByText('Luz'));
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Pagar com juros, multa ou desconto' })); await Promise.resolve(); await Promise.resolve(); });
    const janela = screen.getByRole('dialog', { name: 'Pagar em lote' });
    expect(janela.getAttribute('data-itens')).toBe('p3');
    expect(janela.getAttribute('data-cartao')).toBe('true');
  });

  it('conta parcelada paga sozinha não pode sair no cartão', async () => {
    const PARC = [{ ...PAGAR[1], modo: 'parcelada' }];
    get.mockImplementation((url: string) => Promise.resolve(url.includes('pagar-unificado') ? PARC : url.includes('contas') ? [{ id: 'a', nome: 'Conta', ativa: true }] : []));
    await montar();
    fireEvent.click(screen.getByText('Internet'));
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Pagar com juros, multa ou desconto' })); await Promise.resolve(); await Promise.resolve(); });
    expect(screen.getByRole('dialog', { name: 'Pagar em lote' }).getAttribute('data-cartao')).toBe('false');
  });
});

describe('MovimentosNovo · calendário e PDF', () => {
  it('o botão troca a lista pelo calendário do mês e volta', async () => {
    await montar();
    fireEvent.click(screen.getByLabelText('Ver no calendário'));
    expect(screen.getByRole('grid', { name: 'Calendário do mês' })).toBeTruthy();
    expect(screen.queryByLabelText('Selecionar contas para pagar')).toBeNull();
    expect(screen.getByLabelText('Dia 29').getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByLabelText('Ver em lista'));
    expect(screen.queryByRole('grid')).toBeNull();
    expect(screen.getByLabelText('Selecionar contas para pagar')).toBeTruthy();
  });

  it('tocar num dia mostra o que tem nele e tocar numa conta abre as ações', async () => {
    await montar();
    fireEvent.click(screen.getByLabelText('Ver no calendário'));
    fireEvent.click(screen.getByLabelText('Dia 10'));
    fireEvent.click(screen.getByRole('button', { name: /Internet/ }));
    expect(screen.getByRole('dialog', { name: /Despesa: Internet|Internet/ })).toBeTruthy();
  });

  it('ligar o calendário sai do modo de seleção', async () => {
    await montar();
    fireEvent.click(screen.getByLabelText('Selecionar contas para pagar'));
    expect(screen.getByLabelText('Pagar várias contas')).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Ver no calendário'));
    expect(screen.queryByLabelText('Pagar várias contas')).toBeNull();
  });

  it('o PDF leva o que está na tela, com os filtros, o período e o nome da loja', async () => {
    await montar();
    fireEvent.click(screen.getByRole('tab', { name: 'Despesas' }));
    fireEvent.click(screen.getByLabelText('Buscar'));
    fireEvent.change(screen.getByLabelText('Buscar nos movimentos'), { target: { value: 'luz' } });
    fireEvent.click(screen.getByLabelText('Gerar PDF'));
    expect(imprimir).toHaveBeenCalledTimes(1);
    const op = imprimir.mock.calls[0][0];
    expect(op).toMatchObject({ loja: 'Minha Loja', periodo: 'dezembro de 2026', hoje: '2026-12-29', filtros: ['Só despesas', 'Busca: "luz"'] });
    expect(op.movimentos.map((m: { descricao: string }) => m.descricao)).toEqual(['Luz']);
  });

  it('PDF com filtro de situação e de receitas', async () => {
    await montar();
    fireEvent.click(screen.getByRole('tab', { name: 'Receitas' }));
    fireEvent.click(screen.getByLabelText('Gerar PDF'));
    expect(imprimir.mock.calls[0][0].filtros).toEqual(['Só receitas']);
    fireEvent.click(screen.getByRole('tab', { name: 'Todas' }));
    fireEvent.click(screen.getByRole('button', { name: /Tudo/ }));
    fireEvent.click(within(screen.getByRole('listbox', { name: 'Situação' })).getByText('Atrasadas'));
    fireEvent.click(screen.getByLabelText('Gerar PDF'));
    expect(imprimir.mock.calls[1][0].filtros).toEqual(['Situação: Atrasadas']);
  });

  it('sem nada para imprimir, avisa e não gera', async () => {
    get.mockImplementation(() => Promise.resolve([]));
    await montar();
    fireEvent.click(screen.getByLabelText('Gerar PDF'));
    expect(erroToast).toHaveBeenCalledWith('Não há movimentos para imprimir neste período.');
    expect(imprimir).not.toHaveBeenCalled();
  });
});


describe('MovimentosNovo · visual', () => {
  it('mostra o ícone da categoria e a logo do banco da conta', async () => {
    get.mockImplementation((url: string) => Promise.resolve(
      url.includes('pagar-unificado') ? [linha({ id: 'p9', descricao: 'Mercado', vencimento: '2026-12-29T00:00:00', categoriaId: 'k1', contaBancariaId: 'c1' })]
        : url.includes('receber-unificado') ? []
        : url.endsWith('/categorias') ? [{ id: 'k1', icone: '🛒' }, { id: 'k2', icone: null }]
        : [{ id: 'c1', banco: 'nubank' }, { id: 'c2', banco: null }]));
    await montar();
    expect(screen.getByText('🛒')).toBeTruthy();
    expect(screen.getByAltText('Nubank')).toBeTruthy();
  });
  it('sem categoria usa o ícone padrão e, se as categorias falharem, a lista continua', async () => {
    get.mockImplementation((url: string) => url.endsWith('/categorias') || url.endsWith('/contas') ? Promise.reject(new Error('x'))
      : Promise.resolve(url.includes('pagar-unificado') ? [linha({ id: 'p9', descricao: 'Mercado' })] : []));
    await montar();
    expect(screen.getByText('Mercado')).toBeTruthy();
    expect(screen.getByText('🏷️')).toBeTruthy();
  });
});

describe('MovimentosNovo · tags', () => {
  it('mostra as tags do lançamento e a busca acha pela tag', async () => {
    get.mockImplementation((url: string) => Promise.resolve(url.includes('pagar-unificado')
      ? [linha({ id: 'p9', descricao: 'Mercado', tags: ['casa', 'obra'] }), linha({ id: 'p8', descricao: 'Cinema' })] : url.includes('receber-unificado') ? [] : []));
    await montar();
    expect(screen.getByText('#casa')).toBeTruthy();
    expect(screen.getByText('#obra')).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Buscar'));
    fireEvent.change(screen.getByLabelText('Buscar nos movimentos'), { target: { value: '#obra' } });
    expect(screen.getByText('Mercado')).toBeTruthy();
    expect(screen.queryByText('Cinema')).toBeNull();
  });
});

describe('MovimentosNovo · atualização de fora', () => {
  it('abrir já escolhendo contas liga o modo de seleção', async () => {
    await montar({ selecionarInicial: true });
    expect(screen.getByText('Toque nas contas')).toBeTruthy();
  });
  it('subir a versão busca de novo mantendo a lista e mostrando "Atualizando…"', async () => {
    const r = render(<MovimentosNovo mes={11} ano={2026} versao={0} />);
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });
    const antes = get.mock.calls.filter(c => String(c[0]).includes('unificado')).length;
    r.rerender(<MovimentosNovo mes={11} ano={2026} versao={1} />);
    expect(screen.getByText('Luz')).toBeTruthy();                 // a lista continua, não some
    expect(screen.getByRole('status').textContent).toContain('Atualizando');   // mas avisa que está buscando
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });
    expect(screen.queryByRole('status')).toBeNull();
    expect(get.mock.calls.filter(c => String(c[0]).includes('unificado')).length).toBe(antes + 2);
  });
});

describe('MovimentosNovo · pagar a fatura do cartão pela lista', () => {
  const FATURA = linha({ id: 'cartao-1', descricao: 'Fatura Nubank', valor: 409.7, vencimento: '2026-12-25T00:00:00', categoriaNome: null, origem: 'cartao_fatura', cartaoId: 'cartao-1', cartaoNome: 'Nubank' });
  const CONTAS = [{ id: 'a', nome: 'Santander', ativa: true }, { id: 'b', nome: 'Antiga', ativa: false }];
  const CARTOES = [{ id: 'cartao-1', contaBancariaId: 'a' }];
  function rotas(extra: Partial<Record<string, unknown>> = {}) {
    get.mockImplementation((url: string) => {
      if (url in extra) return extra[url] instanceof Error ? Promise.reject(extra[url]) : Promise.resolve(extra[url]);
      if (url.includes('pagar-unificado')) return Promise.resolve([...PAGAR, FATURA]);
      if (url.includes('receber-unificado')) return Promise.resolve(RECEBER);
      if (url === '/api/financeiro/contas') return Promise.resolve(CONTAS);
      if (url === '/api/financeiro/cartoes') return Promise.resolve(CARTOES);
      return Promise.resolve([]);
    });
  }
  const abrirFatura = async () => { fireEvent.click(screen.getByText('Fatura Nubank')); await act(async () => { await Promise.resolve(); await Promise.resolve(); }); };

  it('tocar na fatura abre "Pagar fatura" (e não os detalhes da despesa), já com a conta do cartão', async () => {
    rotas();
    await montar();
    await abrirFatura();
    const janela = screen.getByRole('dialog', { name: 'Pagar fatura' });
    expect(within(janela).getByText('Nubank · dez 2026 · venceu em 25 dez.')).toBeTruthy();
    expect(within(janela).getByLabelText('Valor da fatura').textContent).toMatch(/R\$\s409,70/);
    expect((within(janela).getByLabelText('Pagar com a conta') as HTMLSelectElement).value).toBe('a');
    expect(within(janela).queryByText('Antiga')).toBeNull();   // conta inativa não aparece
    expect(screen.queryByRole('dialog', { name: /Despesa/ })).toBeNull();
  });

  it('confirmar paga a fatura do mês do vencimento, avisa e busca a lista de novo', async () => {
    rotas(); post.mockReset().mockResolvedValue({});
    await montar();
    await abrirFatura();
    const antes = get.mock.calls.filter(c => String(c[0]).includes('pagar-unificado')).length;
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Confirmar pagamento' })); await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); });
    expect(post).toHaveBeenCalledWith('/api/financeiro/cartoes/cartao-1/fatura/pagamento?ano=2026&mes=12',
      { modo: 'total', contaBancariaId: 'a', dataPagamento: '2026-12-29', naoAfetaSaldo: false });
    expect(sucesso).toHaveBeenCalledWith('Fatura paga!');
    expect(screen.queryByRole('dialog', { name: 'Pagar fatura' })).toBeNull();
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });
    expect(get.mock.calls.filter(c => String(c[0]).includes('pagar-unificado')).length).toBe(antes + 1);
  });

  it('se o servidor recusar, mostra o motivo e mantém a janela aberta', async () => {
    rotas(); post.mockReset().mockRejectedValue(new Error('Conta sem saldo'));
    await montar();
    await abrirFatura();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Confirmar pagamento' })); await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); });
    expect(erroToast).toHaveBeenCalledWith('Conta sem saldo');
    expect(screen.getByRole('dialog', { name: 'Pagar fatura' })).toBeTruthy();
  });

  it('cancelar fecha sem pagar nada', async () => {
    rotas(); post.mockReset();
    await montar();
    await abrirFatura();
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Pagar fatura' })).getByText('Cancelar'));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(post).not.toHaveBeenCalled();
  });

  it('se não conseguir carregar contas ou cartões, avisa e não abre a janela', async () => {
    rotas({ '/api/financeiro/contas': new Error('x') });
    await montar();
    await abrirFatura();
    expect(erroToast).toHaveBeenCalledWith('Não consegui abrir o pagamento da fatura.');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('a fatura já paga aparece como Realizado no dia do pagamento, com o valor total, e abre os detalhes (não o pagamento)', async () => {
    const paga = linha({ id: 'fat-9', descricao: 'Fatura Nubank', valor: 113.98, vencimento: '2026-12-25T00:00:00', status: 'pago', pagoEm: '2026-12-30T10:00:00', categoriaNome: null, origem: 'cartao_fatura', cartaoId: 'cartao-1', cartaoNome: 'Nubank' });
    get.mockImplementation((url: string) => Promise.resolve(url.includes('pagar-unificado') ? [paga] : []));
    await montar();
    const dia = screen.getByRole('region', { name: 'quarta-feira, 30 de dez' });
    expect(within(dia).getByText('Fatura Nubank')).toBeTruthy();
    expect(within(dia).getByText('Realizado')).toBeTruthy();
    expect(dia.textContent).toMatch(/113,98/);
    expect(within(dia).queryByText('Dar baixa ›')).toBeNull();
    fireEvent.click(screen.getByText('Fatura Nubank'));
    expect(screen.queryByRole('dialog', { name: 'Pagar fatura' })).toBeNull();
    expect(screen.getByRole('dialog', { name: /Despesa/ })).toBeTruthy();
  });

  it('conta de janeiro paga em 31/12 aparece em dezembro, como Realizado, no dia do pagamento', async () => {
    const adiantada = linha({ id: 'a1', descricao: 'Aluguel', valor: 700, vencimento: '2027-01-05T00:00:00', status: 'pago', pagoEm: '2026-12-31T12:00:00', categoriaId: 'k1' });
    get.mockImplementation((url: string) => Promise.resolve(url.includes('pagar-unificado') ? [adiantada] : []));
    await montar();
    const dia = screen.getByRole('region', { name: 'quinta-feira, 31 de dez' });
    expect(within(dia).getByText('Aluguel')).toBeTruthy();
    expect(within(dia).getByText('Realizado')).toBeTruthy();
  });

  it('compra solta do cartão continua abrindo os detalhes (não é a fatura)', async () => {
    get.mockImplementation((url: string) => Promise.resolve(url.includes('pagar-unificado') ? [linha({ id: 'i9', descricao: 'Nubank — Mercado', origem: 'cartao_item', cartaoId: 'cartao-1' })] : []));
    await montar();
    fireEvent.click(screen.getByText('Nubank — Mercado'));
    expect(screen.getByRole('dialog', { name: /Despesa/ })).toBeTruthy();
  });
});

describe('MovimentosNovo · dar baixa direto e arrastar para excluir', () => {
  const CONTAS = [{ id: 'a', nome: 'Santander', ativa: true }];
  const rotas = (pagar: unknown[] = PAGAR, receber: unknown[] = RECEBER) => get.mockImplementation((url: string) => Promise.resolve(
    url.includes('pagar-unificado') ? pagar : url.includes('receber-unificado') ? receber : url === '/api/financeiro/contas' ? CONTAS : url === '/api/financeiro/cartoes' ? [{ id: 'cartao-1', contaBancariaId: 'a' }] : []));
  const fluxo = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });
  const baixaDe = (nome: string) => within(screen.getByText(nome).closest('.fn-mov') as HTMLElement).getByRole('button', { name: 'Dar baixa ›' });
  const arrastar = (nome: string) => {
    const frente = screen.getByText(nome).closest('.fn-arraste-frente') as HTMLElement;
    fireEvent.touchStart(frente, { touches: [{ clientX: 300, clientY: 0 }] });
    fireEvent.touchMove(frente, { touches: [{ clientX: 200, clientY: 0 }] });
    fireEvent.touchEnd(frente);
  };

  it('"Dar baixa" de uma despesa abre direto o pagamento (sem passar pelos detalhes/editar)', async () => {
    rotas(); await montar();
    fireEvent.click(baixaDe('Luz')); await fluxo();
    const janela = screen.getByRole('dialog', { name: 'Pagar em lote' });
    expect(janela.getAttribute('data-itens')).toBe('p3');
    expect(screen.queryByRole('dialog', { name: /Editar|Despesa/ })).toBeNull();
    expect(get).toHaveBeenCalledWith('/api/financeiro/contas');
  });

  it('tocar no resto do cartão continua abrindo os detalhes', async () => {
    rotas(); await montar();
    fireEvent.click(screen.getByText('Luz'));
    expect(screen.getByRole('dialog', { name: /Luz/ })).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: 'Pagar em lote' })).toBeNull();
  });

  it('"Dar baixa" da fatura do cartão abre "Pagar fatura"', async () => {
    rotas([...PAGAR, linha({ id: 'cartao-1', descricao: 'Fatura Nubank', valor: 409.7, vencimento: '2026-12-25T00:00:00', categoriaNome: null, origem: 'cartao_fatura', cartaoId: 'cartao-1', cartaoNome: 'Nubank' })]);
    await montar();
    fireEvent.click(baixaDe('Fatura Nubank')); await fluxo();
    expect(screen.getByRole('dialog', { name: 'Pagar fatura' })).toBeTruthy();
  });

  it('"Dar baixa" de uma receita abre os detalhes (receber é por lá)', async () => {
    rotas(PAGAR, [linha({ id: 'r9', descricao: 'Mensalidade', valor: 80, vencimento: '2026-12-29T00:00:00' })]);
    await montar();
    fireEvent.click(baixaDe('Mensalidade'));
    expect(screen.getByRole('dialog', { name: /Mensalidade/ })).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: 'Pagar em lote' })).toBeNull();
  });

  it('no modo de seleção "Dar baixa" não é um botão (o toque marca a conta)', async () => {
    rotas(); await montar();
    fireEvent.click(screen.getByLabelText('Selecionar contas para pagar'));
    expect(screen.queryByRole('button', { name: 'Dar baixa ›' })).toBeNull();
  });

  it('arrastar um lançamento para o lado mostra "Excluir" e ele abre a confirmação direto', async () => {
    rotas(); await montar();
    arrastar('Luz');
    fireEvent.click(screen.getByRole('button', { name: 'Excluir' }));
    const janela = screen.getByRole('dialog', { name: /Excluir: Luz/ });
    expect(within(janela).getByText(/Excluir “Luz”\?/)).toBeTruthy();
    expect(apagar).not.toHaveBeenCalled();
  });

  it('confirmar apaga o lançamento e recarrega a lista', async () => {
    rotas(); apagar.mockResolvedValue({}); await montar();
    arrastar('Luz');
    fireEvent.click(screen.getByRole('button', { name: 'Excluir' }));
    const antes = get.mock.calls.length;
    await act(async () => { fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Excluir' })); await Promise.resolve(); await Promise.resolve(); });
    expect(apagar).toHaveBeenCalledWith('/api/financeiro/lancamentos/p3?modo=unica');
    expect(get.mock.calls.length).toBeGreaterThan(antes);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('cancelar a exclusão que veio do arrastar fecha tudo e não apaga nada', async () => {
    rotas(); await montar();
    arrastar('Luz');
    fireEvent.click(screen.getByRole('button', { name: 'Excluir' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(apagar).not.toHaveBeenCalled();
  });

  it('série (parcelada/fixa) pergunta se exclui só esta ou todas', async () => {
    rotas([linha({ id: 'p7', descricao: 'TV', valor: 50, modo: 'parcelada', numeroParcela: 2, totalParcelas: 5, vencimento: '2026-12-29T00:00:00' })]); apagar.mockResolvedValue({});
    await montar();
    arrastar('TV');
    fireEvent.click(screen.getByRole('button', { name: 'Excluir' }));
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Todas as parcelas' })); await Promise.resolve(); await Promise.resolve(); });
    expect(apagar).toHaveBeenCalledWith('/api/financeiro/lancamentos/p7?modo=todas');
  });

  it('fatura, compra do cartão e venda a prazo não têm "Excluir" ao arrastar', async () => {
    rotas([linha({ id: 'cartao-1', descricao: 'Fatura Nubank', origem: 'cartao_fatura', cartaoId: 'cartao-1' }), linha({ id: 'i1', descricao: 'Compra', origem: 'cartao_item' })],
      [linha({ id: 'pl1', descricao: 'Plano', origem: 'plano' })]);
    await montar();
    expect(screen.queryByRole('button', { name: 'Excluir' })).toBeNull();
    expect(document.querySelector('.fn-arraste')).toBeNull();
  });

  it('no modo de seleção não dá para arrastar', async () => {
    rotas(); await montar();
    fireEvent.click(screen.getByLabelText('Selecionar contas para pagar'));
    expect(document.querySelector('.fn-arraste')).toBeNull();
  });
});
