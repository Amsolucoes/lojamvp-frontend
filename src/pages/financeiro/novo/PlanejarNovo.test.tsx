// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PlanejarNovo } from './PlanejarNovo';

const get = vi.fn();
const put = vi.fn();
const del = vi.fn();
const post = vi.fn();
const sucesso = vi.fn();
const erro = vi.fn();
vi.mock('../../../services/api', () => ({ api: { get: (...a: unknown[]) => get(...a), put: (...a: unknown[]) => put(...a), delete: (...a: unknown[]) => del(...a), post: (...a: unknown[]) => post(...a), patch: vi.fn() } }));
vi.mock('../../../context/ToastContext', () => ({ useToast: () => ({ sucesso: (m: string) => sucesso(m), erro: (m: string) => erro(m) }) }));

const cat = (id: string, o: object = {}) => ({ categoriaId: id, nome: id, icone: '🛒', ativo: true, valor: 100, gastoAvulso: 0, gastoCartao: 0, gasto: 0, ...o });
const rec = (id: string, o: object = {}) => ({ categoriaId: id, nome: id, icone: '💰', ativo: true, valor: 100, recebido: 0, aReceber: 0, total: 0, ...o });
const PLANO = {
  ano: 2026, mes: 12, totalPlanejado: 300, gastoPlanejadas: 200, gastoTotal: 240,
  categorias: [cat('Mercado', { gasto: 90 }), cat('Lazer', { valor: 100, gasto: 120 }), cat('Transporte', { ativo: false, valor: 0, gasto: 20 })],
  categoriasReceita: [rec('Salário', { valor: 1000, recebido: 400, total: 400 }), rec('Extras', { ativo: false, valor: 0, total: 50 })],
  metas: [
    { id: 'm1', nome: 'Viagem', icone: '✈️', valorAlvo: 2000, valorGuardado: 500, dataAlvo: '2027-06-01T00:00:00', porMes: 250 },
    { id: 'm2', nome: 'Reserva', icone: null, valorAlvo: 100, valorGuardado: 100, dataAlvo: null, porMes: null },
  ],
};
const VAZIO = { ...PLANO, categorias: [], categoriasReceita: [], metas: [] };

const fluxo = async () => { await act(async () => { for (let i = 0; i < 4; i++) await Promise.resolve(); }); };
const montar = async (mes = 11) => { render(<PlanejarNovo mes={mes} ano={2026} />); await fluxo(); };
const tecla = (t: string) => fireEvent.click(screen.getByLabelText(t));
const abrirLimite = (nome: string, rotulo = '✎ Editar limite') => { fireEvent.click(screen.getByLabelText(`${nome}, ver lançamentos`)); fireEvent.click(screen.getByText(rotulo)); };
const aba = (nome: string) => fireEvent.click(screen.getByRole('tab', { name: nome }));
beforeEach(() => { get.mockReset(); del.mockReset(); put.mockReset(); post.mockReset(); sucesso.mockReset(); erro.mockReset(); get.mockResolvedValue(PLANO); put.mockResolvedValue({}); post.mockResolvedValue({}); });
afterEach(cleanup);

describe('PlanejarNovo · despesas', () => {
  it('mostra o gasto contra o planejado e a categoria que estourou primeiro', async () => {
    await montar();
    expect(get).toHaveBeenCalledWith('/api/financeiro/planejamento?ano=2026&mes=12');
    const hero = screen.getByLabelText('Despesas planejadas');
    expect(hero.textContent).toMatch(/210,00/);
    expect(hero.textContent).toMatch(/200,00 planejados|de R\$\s200,00/);
    expect(hero.textContent).toMatch(/Passou R\$\s10,00/);
    expect(screen.getAllByRole('img', { name: /do planejado/ }).length).toBeGreaterThan(1);
    expect(screen.getByText('120%')).toBeTruthy();
    expect(screen.getByText('Sem limite')).toBeTruthy();
    expect(screen.getByText(/R\$\s20,00 neste mês · sem limite/)).toBeTruthy();
  });

  it('sem limites mostra a dica; sem categorias, o aviso', async () => {
    get.mockResolvedValue(VAZIO);
    await montar();
    expect(screen.getByText(/Defina um limite/)).toBeTruthy();
    expect(screen.getByText('Nenhuma categoria de despesa cadastrada.')).toBeTruthy();
  });

  it('o que resta aparece quando ainda há folga', async () => {
    get.mockResolvedValue({ ...PLANO, categorias: [cat('Mercado', { gasto: 30 })] });
    await montar();
    expect(screen.getByLabelText('Despesas planejadas').textContent).toMatch(/Restam R\$\s70,00/);
  });

  it('edita o limite de uma categoria e manda a lista completa', async () => {
    await montar();
    abrirLimite('Mercado');
    expect(screen.getByRole('dialog', { name: 'Planejar Mercado' })).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Limite do mês'));
    tecla('Limpar'); tecla('2'); tecla('5'); tecla('0'); tecla('Confirmar');
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Salvar' })); await Promise.resolve(); await Promise.resolve(); });
    const { itens } = put.mock.calls[0][1];
    expect(put.mock.calls[0][0]).toBe('/api/financeiro/planejamento/categorias');
    expect(itens).toHaveLength(5);
    expect(itens.find((i: { categoriaId: string; tipo: string }) => i.categoriaId === 'Mercado' && i.tipo === 'pagar')).toEqual({ categoriaId: 'Mercado', tipo: 'pagar', ativo: true, valor: 250 });
    expect(sucesso).toHaveBeenCalledWith('Planejamento salvo.');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('definir limite numa categoria sem limite liga e salva; desligar zera', async () => {
    await montar();
    abrirLimite('Transporte', '✎ Definir limite');
    fireEvent.click(screen.getByLabelText('Limite do mês'));
    tecla('8'); tecla('0'); tecla('Confirmar');
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Salvar' })); await Promise.resolve(); await Promise.resolve(); });
    expect(put.mock.calls[0][1].itens.find((i: { categoriaId: string }) => i.categoriaId === 'Transporte')).toMatchObject({ ativo: true, valor: 80 });
    abrirLimite('Lazer');
    fireEvent.click(screen.getByLabelText('Acompanhar o limite desta categoria'));
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Salvar' })); await Promise.resolve(); await Promise.resolve(); });
    expect(put.mock.calls[1][1].itens.find((i: { categoriaId: string }) => i.categoriaId === 'Lazer')).toMatchObject({ ativo: false, valor: 0 });
  });

  it('não deixa salvar limite zerado e fechar não salva nada', async () => {
    await montar();
    abrirLimite('Transporte', '✎ Definir limite');
    expect((screen.getByRole('button', { name: 'Salvar' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByLabelText('Fechar'));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(put).not.toHaveBeenCalled();
  });

  it('mostra o erro se salvar falhar e mantém a janela', async () => {
    put.mockRejectedValue(new Error('Sem permissão'));
    await montar();
    abrirLimite('Mercado');
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Salvar' })); await Promise.resolve(); await Promise.resolve(); });
    expect(erro).toHaveBeenCalledWith('Sem permissão');
    expect(screen.getByRole('dialog')).toBeTruthy();
  });
});

describe('PlanejarNovo · receitas', () => {
  it('mostra o recebido contra o esperado', async () => {
    await montar();
    aba('Receitas');
    const hero = screen.getByLabelText('Receitas esperadas');
    expect(hero.textContent).toMatch(/400,00/);
    expect(hero.textContent).toMatch(/Faltam R\$\s600,00/);
    expect(screen.getByText('40%')).toBeTruthy();
    expect(screen.getByText('Sem meta')).toBeTruthy();
  });

  it('meta batida e dica sem metas', async () => {
    get.mockResolvedValue({ ...PLANO, categoriasReceita: [rec('Salário', { valor: 100, recebido: 150, total: 150 })] });
    await montar();
    aba('Receitas');
    expect(screen.getByText('Meta do mês batida!')).toBeTruthy();
    cleanup();
    get.mockResolvedValue(VAZIO);
    await montar();
    aba('Receitas');
    expect(screen.getByText(/Diga quanto espera receber/)).toBeTruthy();
    expect(screen.getByText('Nenhuma categoria de receita cadastrada.')).toBeTruthy();
  });

  it('edita a meta de uma receita', async () => {
    await montar();
    aba('Receitas');
    fireEvent.click(screen.getByText('Extras'));
    expect(screen.getByLabelText('Acompanhar esta receita')).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Quanto espera receber no mês'));
    tecla('3'); tecla('0'); tecla('0'); tecla('Confirmar');
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Salvar' })); await Promise.resolve(); await Promise.resolve(); });
    expect(put.mock.calls[0][1].itens.find((i: { categoriaId: string; tipo: string }) => i.categoriaId === 'Extras' && i.tipo === 'receber')).toMatchObject({ ativo: true, valor: 300 });
  });
});

describe('PlanejarNovo · metas', () => {
  it('mostra o progresso, quanto falta e quando termina', async () => {
    await montar();
    aba('Metas');
    expect(screen.getByText('25%')).toBeTruthy();
    expect(screen.getByText(/Faltam R\$\s1\.500,00 até jun\/2027 · R\$\s250,00 por mês/)).toBeTruthy();
    expect(screen.getByText('Meta concluída! 🎉')).toBeTruthy();
  });

  it('sem metas mostra um aviso', async () => {
    get.mockResolvedValue(VAZIO);
    await montar();
    aba('Metas');
    expect(screen.getByText(/Nenhuma meta ainda/)).toBeTruthy();
    expect(screen.getByText('Nova meta')).toBeTruthy();
  });

  it('guarda dinheiro na meta', async () => {
    await montar();
    aba('Metas');
    fireEvent.click(screen.getAllByText('Guardar ou retirar')[0]);
    fireEvent.click(screen.getByLabelText('Valor'));
    tecla('1'); tecla('0'); tecla('0'); tecla('Confirmar');
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Guardar' })); await Promise.resolve(); await Promise.resolve(); });
    expect(post).toHaveBeenCalledWith('/api/financeiro/planejamento/metas/m1/aportar', { valor: 100 });
    expect(sucesso).toHaveBeenCalledWith('Valor guardado!');
  });

  it('retira dinheiro da meta (valor negativo)', async () => {
    await montar();
    aba('Metas');
    fireEvent.click(screen.getAllByText('Guardar ou retirar')[0]);
    const janela = within(screen.getByRole('dialog'));
    fireEvent.click(janela.getByRole('tab', { name: 'Retirar' }));
    fireEvent.click(screen.getByLabelText('Valor'));
    tecla('5'); tecla('Confirmar');
    await act(async () => { fireEvent.click(janela.getAllByRole('button', { name: 'Retirar' }).find(b => b.getAttribute('role') !== 'tab')!); await Promise.resolve(); await Promise.resolve(); });
    expect(post).toHaveBeenCalledWith('/api/financeiro/planejamento/metas/m1/aportar', { valor: -5 });
    expect(sucesso).toHaveBeenCalledWith('Valor retirado.');
  });

  it('erro ao guardar mostra a mensagem', async () => {
    post.mockRejectedValue(new Error('Valor inválido'));
    await montar();
    aba('Metas');
    fireEvent.click(screen.getAllByText('Guardar ou retirar')[0]);
    fireEvent.click(screen.getByLabelText('Valor'));
    tecla('1'); tecla('Confirmar');
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Guardar' })); await Promise.resolve(); await Promise.resolve(); });
    expect(erro).toHaveBeenCalledWith('Valor inválido');
  });

  it('fechar a janela de guardar não manda nada', async () => {
    await montar();
    aba('Metas');
    fireEvent.click(screen.getAllByText('Guardar ou retirar')[0]);
    fireEvent.click(screen.getByLabelText('Fechar'));
    expect(post).not.toHaveBeenCalled();
  });
});

describe('PlanejarNovo · carregamento', () => {
  it('avisa se não carregar', async () => {
    get.mockRejectedValue(new Error('x'));
    await montar();
    expect(screen.getByRole('alert').textContent).toMatch(/planejamento/);
  });
  it('trocar o mês do topo busca o planejamento do novo mês', async () => {
    const r = render(<PlanejarNovo mes={11} ano={2026} />);
    await fluxo();
    r.rerender(<PlanejarNovo mes={10} ano={2026} />);
    await fluxo();
    expect(get).toHaveBeenCalledWith('/api/financeiro/planejamento?ano=2026&mes=11');
  });
});

describe('PlanejarNovo · criar, editar e excluir metas', () => {
  it('"Nova meta" cria e a lista busca de novo', async () => {
    await montar();
    aba('Metas');
    fireEvent.click(screen.getByText('Nova meta'));
    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'Casa' } });
    fireEvent.click(screen.getByLabelText('Quanto quer juntar'));
    tecla('9'); tecla('Confirmar');
    const antes = get.mock.calls.length;
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Salvar' })); await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); });
    expect(post).toHaveBeenCalledWith('/api/financeiro/planejamento/metas', expect.objectContaining({ nome: 'Casa', valorAlvo: 9 }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(get.mock.calls.length).toBe(antes + 1);
  });

  it('o lápis abre a edição da meta e excluir busca de novo', async () => {
    await montar();
    aba('Metas');
    fireEvent.click(screen.getByLabelText('Editar meta Viagem'));
    expect((screen.getByLabelText('Nome') as HTMLInputElement).value).toBe('Viagem');
    del.mockResolvedValue({});
    fireEvent.click(screen.getByRole('button', { name: 'Excluir meta' }));
    const antes = get.mock.calls.length;
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Excluir' })); await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); });
    expect(del).toHaveBeenCalledWith('/api/financeiro/planejamento/metas/m1');
    expect(get.mock.calls.length).toBe(antes + 1);
  });

  it('fechar o formulário não muda nada', async () => {
    await montar();
    aba('Metas');
    fireEvent.click(screen.getByText('Nova meta'));
    fireEvent.click(screen.getByLabelText('Fechar'));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(post).not.toHaveBeenCalled();
  });
});


describe('PlanejarNovo · visual do protótipo', () => {
  const DETALHE: Record<string, unknown> = {
    Mercado: { itens: [
      { origem: 'avulso', descricao: 'Feira', valor: 40, data: '2026-12-02T00:00:00', status: 'pago', contaNome: 'Santander', id: 'a' },
      { origem: 'cartao_item', descricao: 'Padaria', valor: 30, data: '2026-12-20T00:00:00', status: 'cartao', cartaoNome: 'Nubank', id: 'b' },
      { origem: 'avulso', descricao: 'Açougue', valor: 20, data: '2026-12-28T00:00:00', status: 'pendente', contaNome: null, id: 'c' },
    ] },
  };
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date(2026, 11, 15, 10));
    get.mockImplementation((url: string) => Promise.resolve(url.includes('balanco-detalhe')
      ? (DETALHE[decodeURIComponent(url.split('categoria=')[1].split('&')[0])] ?? { itens: [] }) : PLANO));
  });
  afterEach(() => { vi.useRealTimers(); });

  it('separa o que já aconteceu do que ainda é previsto no resumo e na categoria', async () => {
    await montar();
    expect(get).toHaveBeenCalledWith('/api/financeiro/balanco-detalhe?ano=2026&mes=12&categoria=Mercado&desmembrar=true');
    const hero = screen.getByLabelText('Despesas planejadas');
    expect(hero.textContent).toMatch(/Previsto\s*R\$\s50,00/);
    expect(hero.textContent).toMatch(/Realizado\s*R\$\s160,00/);
    expect(hero.textContent).toMatch(/■ já aconteceu/);
    expect(screen.getByText(/R\$\s90,00 de R\$\s100,00 · R\$\s50,00 previsto/)).toBeTruthy();
    expect(screen.getByText('Perto do limite')).toBeTruthy();
    expect(screen.getByText('⚠ Passou do limite')).toBeTruthy();
  });

  it('tocar na categoria mostra os lançamentos e tocar de novo esconde', async () => {
    await montar();
    const cab = screen.getByLabelText('Mercado, ver lançamentos');
    expect(cab.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(cab);
    expect(screen.getByLabelText('Mercado, fechar lançamentos').getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByText('Feira')).toBeTruthy();
    expect(screen.getByText(/Santander ·/)).toBeTruthy();
    expect(screen.getByText(/💳 Nubank ·/)).toBeTruthy();
    expect(screen.getByText(/Sem conta ·/)).toBeTruthy();
    expect(screen.getAllByText('Realizado').length).toBe(2);
    expect(screen.getAllByText('Previsto').length).toBeGreaterThan(0);
    expect(screen.getByText('3 lançamentos')).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Mercado, fechar lançamentos'));
    expect(screen.queryByText('Feira')).toBeNull();
  });

  it('categoria sem gasto no mês e falha ao carregar os lançamentos', async () => {
    await montar();
    fireEvent.click(screen.getByLabelText('Lazer, ver lançamentos'));
    expect(screen.getByText('Nenhum gasto nesta categoria neste mês.')).toBeTruthy();
    expect(screen.getByText('0 lançamentos')).toBeTruthy();
    cleanup();
    get.mockImplementation((url: string) => (url.includes('balanco-detalhe') ? Promise.reject(new Error('x')) : Promise.resolve(PLANO)));
    await montar();
    fireEvent.click(screen.getByLabelText('Mercado, ver lançamentos'));
    await fluxo();
    expect(screen.getByText('Não consegui carregar os lançamentos.')).toBeTruthy();
  });

  it('mostra a receita do mês e o Editar leva às receitas', async () => {
    await montar();
    const card = screen.getByLabelText('Receita do mês');
    expect(card.textContent).toMatch(/R\$\s450,00 de R\$\s1\.000,00 esperados/);
    expect(card.textContent).toMatch(/Sobra planejada\+R\$\s800,00/);
    fireEvent.click(within(card).getByText('✎ Editar'));
    expect(screen.getByLabelText('Receitas esperadas')).toBeTruthy();
  });

  it('sobra negativa e receita esperada vinda do servidor', async () => {
    get.mockImplementation((url: string) => Promise.resolve(url.includes('balanco-detalhe') ? { itens: [] } : { ...PLANO, receita: 100 }));
    await montar();
    expect(screen.getByLabelText('Receita do mês').textContent).toMatch(/Sobra planejada−R\$\s100,00/);
  });

  it('categoria sem limite e sem gasto abre direto a janela de limite', async () => {
    get.mockImplementation((url: string) => Promise.resolve(url.includes('balanco-detalhe') ? { itens: [] } : { ...PLANO, categorias: [cat('Pets', { ativo: false, valor: 0, gasto: 0 })] }));
    await montar();
    fireEvent.click(screen.getByText('Pets'));
    expect(screen.getByRole('dialog', { name: 'Planejar Pets' })).toBeTruthy();
  });
});


describe('PlanejarNovo · abrir um lançamento da categoria', () => {
  const linhaPagar = { id: 'a', descricao: 'Feira', categoriaNome: 'Mercado', categoriaId: 'k1', contaBancariaId: 'c1', modo: 'avulsa', valor: 40, vencimento: '2026-12-02T00:00:00', status: 'pago', pagoEm: '2026-12-02T10:00:00', numeroParcela: null, totalParcelas: null, origem: 'avulso', observacao: null };
  const compra = { id: 'b', descricao: 'Padaria', valor: 30, dataCompra: '2026-12-20T00:00:00', categoriaNome: 'Mercado', categoriaId: 'k1', observacao: 'pão', numeroParcela: null, totalParcelas: null };
  const DET = { itens: [
    { origem: 'avulso', descricao: 'Feira', valor: 40, data: '2026-12-02T00:00:00', status: 'pago', contaNome: 'Santander', id: 'a' },
    { origem: 'cartao_item', descricao: 'Padaria', valor: 30, data: '2026-12-20T00:00:00', status: 'cartao', cartaoNome: 'Nubank', id: 'b' },
    { origem: 'cartao_parcela', descricao: 'Parcela do cartão', valor: 5, data: '2026-12-21T00:00:00', status: 'pendente', cartaoNome: 'Nubank', id: 'p' },
  ] };
  function responder(extra: Record<string, unknown> = {}) {
    get.mockImplementation((url: string) => {
      const k = Object.keys(extra).find(x => url.includes(x));
      if (k) { const v = extra[k]; return v instanceof Error ? Promise.reject(v) : Promise.resolve(v); }
      if (url.includes('balanco-detalhe')) return Promise.resolve(url.includes('categoria=Mercado') ? DET : { itens: [] });
      if (url.includes('pagar-unificado')) return Promise.resolve([linhaPagar]);
      if (url.endsWith('/cartoes')) return Promise.resolve([{ id: 'cc1', nome: 'Nubank' }]);
      if (url.includes('/fatura?')) return Promise.resolve({ vencimento: '2027-01-12T00:00:00', total: 30, status: 'pendente', itens: url.includes('mes=1&') || url.includes('ano=2027') ? [compra] : [] });
      if (url.includes('/contas') || url.includes('categorias')) return Promise.resolve([{ id: 'c1', nome: 'Santander', ativa: true }, { id: 'k1', nome: 'Mercado', tipo: 'pagar', icone: '🛒' }]);
      return Promise.resolve(PLANO);
    });
  }
  const abrirLista = () => fireEvent.click(screen.getByLabelText('Mercado, ver lançamentos'));

  it('tocar numa conta da lista abre a edição e salvar atualiza o plano e a lista aberta', async () => {
    responder();
    await montar();
    abrirLista();
    await fluxo();
    expect(screen.queryByRole('button', { name: 'Editar Parcela do cartão' })).toBeNull();   // parcela de cartão não abre
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Editar Feira' })); for (let i = 0; i < 6; i++) await Promise.resolve(); });
    expect(screen.getByText('Editar lançamento')).toBeTruthy();
    expect((screen.getByLabelText('Descrição') as HTMLInputElement).value).toBe('Feira');
    const antes = get.mock.calls.filter(c => String(c[0]).includes('planejamento?')).length;
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Salvar alterações' })); for (let i = 0; i < 8; i++) await Promise.resolve(); });
    expect(put).toHaveBeenCalledWith('/api/financeiro/lancamentos/a?modo=unica', expect.objectContaining({ descricao: 'Feira' }));
    expect(screen.queryByText('Editar lançamento')).toBeNull();
    expect(get.mock.calls.filter(c => String(c[0]).includes('planejamento?')).length).toBe(antes + 1);
  });

  it('tocar numa compra de cartão acha a compra na fatura (no mês seguinte) e abre as ações dela', async () => {
    responder();
    await montar();
    abrirLista();
    await fluxo();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Editar Padaria' })); for (let i = 0; i < 10; i++) await Promise.resolve(); });
    expect(get).toHaveBeenCalledWith('/api/financeiro/cartoes/cc1/fatura?ano=2026&mes=12');
    expect(get).toHaveBeenCalledWith('/api/financeiro/cartoes/cc1/fatura?ano=2027&mes=1');
    expect(screen.getByRole('dialog', { name: /Padaria/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('se não achar o lançamento, avisa', async () => {
    responder({ 'pagar-unificado': [] });
    await montar();
    abrirLista();
    await fluxo();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Editar Feira' })); for (let i = 0; i < 6; i++) await Promise.resolve(); });
    expect(erro).toHaveBeenCalledWith('Não consegui abrir este lançamento.');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('se o cartão ou a compra não forem achados, avisa', async () => {
    responder({ '/cartoes': [] });
    await montar();
    abrirLista();
    await fluxo();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Editar Padaria' })); for (let i = 0; i < 6; i++) await Promise.resolve(); });
    expect(erro).toHaveBeenCalledTimes(1);
    responder({ '/fatura?': { vencimento: '', total: 0, status: 'pendente', itens: [] } });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Editar Padaria' })); for (let i = 0; i < 10; i++) await Promise.resolve(); });
    expect(erro).toHaveBeenCalledTimes(2);
  });
});
