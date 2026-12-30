// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { InicioNovo } from './InicioNovo';

const get = vi.fn();
const post = vi.fn();
vi.mock('../../../services/api', () => ({ api: { get: (...a: unknown[]) => get(...a), post: (...a: unknown[]) => post(...a) } }));
vi.mock('../../../context/ToastContext', () => ({ useToast: () => ({ sucesso: vi.fn(), erro: vi.fn() }) }));

const tot = (o: object = {}) => ({ totalPago: 0, qtdPago: 0, totalPendente: 0, qtdPendente: 0, totalVencido: 0, qtdVencido: 0, ...o });
function respostas(r: Record<string, unknown>) {
  get.mockImplementation((url: string) => {
    const k = Object.keys(r).find(x => url.includes(x));
    const v = k ? r[k] : [];
    return v instanceof Error ? Promise.reject(v) : Promise.resolve(v);
  });
}
const abrir = vi.fn();
const irPara = vi.fn();
const montar = async (mes = 11, ano = 2026) => {
  const r = render(<InicioNovo mes={mes} ano={ano} onAbrirMovimentos={abrir} onIrParaAba={irPara} />);
  await act(async () => { for (let i = 0; i < 4; i++) await Promise.resolve(); });
  return r;
};
beforeEach(() => {
  get.mockReset(); post.mockReset(); post.mockResolvedValue({}); abrir.mockReset(); irPara.mockReset();
  vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date(2026, 11, 29, 10));
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

const RESUMO = { pagar: tot({ totalPago: 10, qtdPago: 1, totalPendente: 200, qtdPendente: 2, totalVencido: 50, qtdVencido: 1 }), receber: tot({ totalPago: 5, qtdPago: 1, totalPendente: 900, qtdPendente: 1 }), previsao: { saldoPrevisto: 650 } };

describe('InicioNovo · resumo do mês', () => {
  it('mostra o saldo previsto, o a receber e o a pagar, e a frase do mês', async () => {
    respostas({ 'resumo-mensal': RESUMO });
    await montar();
    expect(get).toHaveBeenCalledWith('/api/financeiro/resumo-mensal?ano=2026&mes=12');
    expect(screen.getByText('Saldo do mês')).toBeTruthy();
    expect(screen.getByText('previsto no fim de dezembro')).toBeTruthy();
    const resumo = screen.getByLabelText('Resumo do mês');
    expect(resumo.textContent).toMatch(/650,00/);
    expect(screen.getByLabelText(/Ver contas a pagar: A pagar/).textContent).toMatch(/250,00/);
    expect(screen.getByLabelText(/Ver contas a receber: A receber/).textContent).toMatch(/900,00/);
  });

  it('mês passado: recebido, pago e "no fim de"', async () => {
    respostas({ 'resumo-mensal': RESUMO });
    await montar(10);
    expect(screen.getByText('no fim de novembro')).toBeTruthy();
    expect(screen.getByLabelText(/Ver contas a pagar: Pago/).textContent).toMatch(/10,00/);
    expect(screen.getByLabelText(/Ver contas a receber: Recebido/).textContent).toMatch(/5,00/);
    expect(screen.queryByText(/contas? atrasadas?/)).toBeNull();
  });

  it('mostra o saldo nas contas hoje e o andamento do mês', async () => {
    respostas({
      'resumo-mensal': { pagar: tot({ totalPago: 70 }), receber: tot({ totalPendente: 30 }) },
      'financeiro/contas': [{ id: 'a', nome: 'Nubank', saldoAtual: 1000, ativa: true }, { id: 'b', nome: 'Caixa', saldoAtual: -200, ativa: true }],
    });
    await montar();
    expect(screen.getByText(/Saldo nas contas hoje/)).toBeTruthy();
    expect(screen.getByText('Já aconteceu 70%')).toBeTruthy();
    expect(screen.getByText('Falta 30%')).toBeTruthy();
    expect(screen.getByRole('img', { name: '70% do movimento do mês já aconteceu' })).toBeTruthy();
    expect(screen.getByLabelText('Resumo do mês').textContent).toMatch(/800,00/);
  });

  it('os quadrados abrem os movimentos já filtrados (pendentes; no mês passado, realizadas)', async () => {
    respostas({ 'resumo-mensal': RESUMO });
    await montar();
    fireEvent.click(screen.getByLabelText(/Ver contas a pagar/));
    expect(abrir).toHaveBeenLastCalledWith('despesas', 'pendentes');
    fireEvent.click(screen.getByLabelText(/Ver contas a receber/));
    expect(abrir).toHaveBeenLastCalledWith('receitas', 'pendentes');
    cleanup();
    await montar(10);
    fireEvent.click(screen.getByLabelText(/Ver contas a pagar/));
    expect(abrir).toHaveBeenLastCalledWith('despesas', 'realizadas');
    fireEvent.click(screen.getByLabelText(/Ver contas a receber/));
    expect(abrir).toHaveBeenLastCalledWith('receitas', 'realizadas');
  });

  it('as contas atrasadas aparecem separadas em a pagar e a receber e o Ver leva às atrasadas', async () => {
    respostas({ 'resumo-mensal': { pagar: tot({ totalVencido: 80, qtdVencido: 2 }), receber: tot({ totalVencido: 30, qtdVencido: 1 }) } });
    await montar();
    const alerta = screen.getByText('⚠ 3 contas atrasadas').closest('button') as HTMLElement;
    expect(within(alerta).getByText(/80,00/)).toBeTruthy();
    expect(within(alerta).getByText(/30,00/)).toBeTruthy();
    expect(within(alerta).getByText('A pagar')).toBeTruthy();
    expect(within(alerta).getByText('A receber')).toBeTruthy();
    fireEvent.click(alerta);
    expect(abrir).toHaveBeenLastCalledWith('todas', 'atrasadas');
  });

  it('uma só atrasada usa o singular e só mostra o lado que tem', async () => {
    respostas({ 'resumo-mensal': { pagar: tot({ totalVencido: 80, qtdVencido: 1 }), receber: tot() } });
    await montar();
    const alerta = screen.getByText('⚠ 1 conta atrasada').closest('button') as HTMLElement;
    expect(within(alerta).queryByText('A receber')).toBeNull();
    cleanup();
    respostas({ 'resumo-mensal': { pagar: tot(), receber: tot({ totalVencido: 30, qtdVencido: 1 }) } });
    await montar();
    expect(within(screen.getByText('⚠ 1 conta atrasada').closest('button') as HTMLElement).queryByText('A pagar')).toBeNull();
  });

  it('sem nada atrasado não mostra o aviso', async () => {
    respostas({ 'resumo-mensal': { pagar: tot(), receber: tot() } });
    await montar();
    expect(screen.queryByText(/⚠/)).toBeNull();
  });

  it('se o resumo falhar, avisa', async () => {
    respostas({ 'resumo-mensal': new Error('x'), 'financeiro/contas': new Error('x'), 'alertas-vencimento': new Error('x') });
    await montar();
    expect(screen.getByRole('alert').textContent).toMatch(/resumo/);
  });

  it('ao trocar de mês mantém os números antigos até chegar o novo (para eles "contarem")', async () => {
    respostas({ 'resumo-mensal': RESUMO });
    const r = await montar();
    let liberar: (v: unknown) => void = () => undefined;
    get.mockImplementation((url: string) => (url.includes('resumo-mensal') ? new Promise(res => { liberar = res; }) : Promise.resolve([])));
    r.rerender(<InicioNovo mes={10} ano={2026} onAbrirMovimentos={abrir} onIrParaAba={irPara} />);
    expect(screen.getByLabelText('Resumo do mês').textContent).toMatch(/650,00/);
    expect(document.querySelector('.layout-spinner')).toBeNull();
    await act(async () => { liberar({ pagar: tot(), receber: tot(), previsao: { saldoPrevisto: 1 } }); await Promise.resolve(); await Promise.resolve(); });
    expect(screen.getByLabelText('Resumo do mês').textContent).toMatch(/1,00/);
  });
});

describe('InicioNovo · pendências e alertas', () => {
  it('despesas e receitas pendentes, com quantas atrasadas, e levam aos movimentos', async () => {
    respostas({ 'resumo-mensal': RESUMO });
    await montar();
    const lista = screen.getByRole('list', { name: 'Pendências e alertas' });
    const desp = within(lista).getByText('Despesas pendentes').closest('button') as HTMLElement;
    expect(desp.textContent).toMatch(/250,00/);
    expect(desp.textContent).toMatch(/1 atrasada/);
    expect(within(desp).getByText('3')).toBeTruthy();
    fireEvent.click(desp);
    expect(abrir).toHaveBeenLastCalledWith('despesas', 'pendentes');
    const rec = within(lista).getByText('Receitas pendentes').closest('button') as HTMLElement;
    expect(rec.textContent).toMatch(/nada atrasado/);
    fireEvent.click(rec);
    expect(abrir).toHaveBeenLastCalledWith('receitas', 'pendentes');
  });

  it('mês passado mostra despesas pagas e receitas recebidas, sem "pagar várias"', async () => {
    respostas({ 'resumo-mensal': RESUMO });
    await montar(10);
    expect(screen.getByText('Despesas pagas')).toBeTruthy();
    expect(screen.getByText('Receitas recebidas')).toBeTruthy();
    expect(screen.queryByText('Pagar várias contas')).toBeNull();
    fireEvent.click(screen.getByText('Despesas pagas'));
    expect(abrir).toHaveBeenLastCalledWith('despesas', 'realizadas');
  });

  it('"Pagar várias contas" soma o vencido e o que vence hoje e abre a seleção', async () => {
    respostas({
      'resumo-mensal': { pagar: tot({ totalVencido: 100, qtdVencido: 2 }), receber: tot() },
      'alertas-vencimento': [{ id: '1', descricao: 'Luz', tipo: 'pagar', valor: 20, vencimento: '2026-12-29T00:00:00', origem: 'avulso' },
        { id: '2', descricao: 'Internet', tipo: 'pagar', valor: 99, vencimento: '2026-12-31T00:00:00', origem: 'avulso' },
        { id: '3', descricao: 'Venda', tipo: 'receber', valor: 40, vencimento: '2026-12-29T00:00:00', origem: 'avulso' }],
    });
    await montar();
    const card = screen.getByText('Pagar várias contas').closest('button') as HTMLElement;
    expect(card.textContent).toMatch(/120,00/);
    expect(within(card).getByText('3')).toBeTruthy();
    fireEvent.click(card);
    expect(abrir).toHaveBeenLastCalledWith('despesas', 'pendentes', true);
  });

  it('cartões: total usado do limite e leva à aba Cartões', async () => {
    respostas({ 'resumo-mensal': RESUMO, 'cartoes-resumo': [{ id: 'a', usado: 300 }, { id: 'b', usado: 200 }] });
    await montar();
    const card = screen.getByText('Cartões').closest('button') as HTMLElement;
    expect(card.textContent).toMatch(/500,00/);
    expect(card.textContent).toMatch(/do limite usado/);
    fireEvent.click(card);
    expect(irPara).toHaveBeenLastCalledWith('cartoes');
  });

  it('sem cartões o cartão some', async () => {
    respostas({ 'resumo-mensal': RESUMO, 'cartoes-resumo': [] });
    await montar();
    expect(screen.queryByText('do limite usado')).toBeNull();
  });

  it('planejamento: % usado e categorias que passaram; leva à aba Planejar', async () => {
    const cat = (id: string, valor: number, gasto: number) => ({ categoriaId: id, nome: id, icone: '🛒', ativo: true, valor, gastoAvulso: gasto, gastoCartao: 0, gasto });
    respostas({ 'resumo-mensal': RESUMO, planejamento: { categorias: [cat('a', 100, 150), cat('b', 100, 50)], categoriasReceita: [], metas: [] } });
    await montar();
    const card = screen.getByText('Planejamento').closest('button') as HTMLElement;
    expect(card.textContent).toMatch(/100%/);
    expect(card.textContent).toMatch(/1 categoria passou do limite/);
    fireEvent.click(card);
    expect(irPara).toHaveBeenLastCalledWith('planejar');
    cleanup();
    respostas({ 'resumo-mensal': RESUMO, planejamento: { categorias: [cat('a', 100, 50)], categoriasReceita: [], metas: [] } });
    await montar();
    expect(screen.getByText('do planejado, tudo no limite')).toBeTruthy();
  });

  it('sem limites planejados não mostra o cartão de planejamento', async () => {
    respostas({ 'resumo-mensal': RESUMO, planejamento: { categorias: [], categoriasReceita: [], metas: [] } });
    await montar();
    expect(screen.queryByText('Planejamento')).toBeNull();
  });
});

describe('InicioNovo · contas', () => {
  it('lista só as contas ativas, com Ver todas e Nova conta levando à aba Contas', async () => {
    respostas({
      'resumo-mensal': { pagar: tot(), receber: tot() },
      'financeiro/contas': [{ id: 'a', nome: 'Nubank', saldoAtual: 1000, ativa: true, banco: 'nubank' }, { id: 'b', nome: 'Caixa', saldoAtual: -200, ativa: true },
        { id: 'c', nome: 'Antiga', saldoAtual: 5, ativa: false }],
    });
    await montar();
    expect(screen.getByText('Nubank')).toBeTruthy();
    expect(screen.getByText('Caixa')).toBeTruthy();
    expect(screen.getByText('C')).toBeTruthy();   // sem banco: inicial da conta
    expect(screen.queryByText('Antiga')).toBeNull();
    fireEvent.click(screen.getByText('Ver todas ›'));
    expect(irPara).toHaveBeenLastCalledWith('contas');
    fireEvent.click(screen.getByText('Nubank'));
    expect(irPara).toHaveBeenCalledTimes(2);
  });

  it('sem contas mostra um aviso; se falhar também segue', async () => {
    respostas({ 'resumo-mensal': { pagar: tot(), receber: tot() }, 'financeiro/contas': [] });
    await montar();
    expect(screen.getByText('Nenhuma conta cadastrada ainda.')).toBeTruthy();
    cleanup();
    respostas({ 'resumo-mensal': { pagar: tot(), receber: tot() }, 'financeiro/contas': new Error('x'), 'alertas-vencimento': new Error('x'), 'cartoes-resumo': new Error('x'), planejamento: new Error('x') });
    await montar();
    expect(screen.getByText('Nenhuma conta cadastrada ainda.')).toBeTruthy();
  });

  it('sem a função de trocar de aba, os toques não quebram', async () => {
    respostas({ 'resumo-mensal': RESUMO, 'financeiro/contas': [{ id: 'a', nome: 'Nubank', saldoAtual: 1, ativa: true }], 'cartoes-resumo': [{ id: 'a', usado: 1 }] });
    render(<InicioNovo mes={11} ano={2026} onAbrirMovimentos={abrir} />);
    await act(async () => { for (let i = 0; i < 4; i++) await Promise.resolve(); });
    fireEvent.click(screen.getByText('Ver todas ›'));
    fireEvent.click(screen.getByText('Cartões'));
    expect(abrir).not.toHaveBeenCalled();
  });

  it('ao sair da tela não atualiza mais nada', async () => {
    respostas({ 'resumo-mensal': { pagar: tot(), receber: tot() } });
    const r = render(<InicioNovo mes={11} ano={2026} onAbrirMovimentos={abrir} />);
    r.unmount();
    await act(async () => { await Promise.resolve(); });
    expect(get).toHaveBeenCalled();
  });
});


describe('InicioNovo · nova conta', () => {
  it('"+ Nova conta" abre a janela ali mesmo e, ao criar, a lista de contas busca de novo', async () => {
    respostas({ 'resumo-mensal': RESUMO, 'financeiro/contas': [] });
    await montar();
    const antes = get.mock.calls.filter(c => String(c[0]).endsWith('/contas')).length;
    fireEvent.click(screen.getByText('+ Nova conta'));
    expect(screen.getByRole('dialog', { name: 'Nova conta' })).toBeTruthy();
    expect(irPara).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByText('+ Nova conta'));
    fireEvent.change(screen.getByLabelText('Nome da conta'), { target: { value: 'Reserva' } });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Criar conta' })); for (let i = 0; i < 6; i++) await Promise.resolve(); });
    expect(post).toHaveBeenCalledWith('/api/financeiro/contas', expect.objectContaining({ nome: 'Reserva' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(get.mock.calls.filter(c => String(c[0]).endsWith('/contas')).length).toBe(antes + 1);
  });
});
