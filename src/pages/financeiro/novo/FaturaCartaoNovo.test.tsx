// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FaturaCartaoNovo } from './FaturaCartaoNovo';

const get = vi.fn();
const post = vi.fn();
const del = vi.fn();
const put = vi.fn();
const sucesso = vi.fn();
const erro = vi.fn();
vi.mock('../../../services/api', () => ({ api: { get: (...a: unknown[]) => get(...a), post: (...a: unknown[]) => post(...a), delete: (...a: unknown[]) => del(...a), put: (...a: unknown[]) => put(...a) } }));
vi.mock('../../../context/ToastContext', () => ({ useToast: () => ({ sucesso: (m: string) => sucesso(m), erro: (m: string) => erro(m) }) }));

const CARTAO = { id: 'c1', nome: 'Nubank', limite: 1000, diaFechamento: 5, diaVencimento: 12, contaBancariaId: 'a', ativo: true, bandeira: 'visa' };
const REFS = { aberta: { ano: 2027, mes: 1 }, fechada: { ano: 2026, mes: 12, total: 100, status: 'pendente' } };
const FATURA = {
  vencimento: '2026-12-12T00:00:00', total: 300, status: 'pendente',
  itens: [{ id: 'i1', descricao: 'Mercado', valor: 200, dataCompra: '2026-12-02T00:00:00', categoriaNome: 'Casa', observacao: 'semana', numeroParcela: 1, totalParcelas: 2 },
    { id: 'i2', descricao: 'Juros', valor: 100, dataCompra: '2026-12-03T00:00:00', categoriaNome: null, observacao: null, numeroParcela: null, totalParcelas: null, ehJurosRotativo: true }],
};
function respostas(fatura: unknown, refs: unknown = REFS) {
  get.mockImplementation((url: string) => {
    if (url.includes('/fatura?')) return fatura instanceof Error ? Promise.reject(fatura) : Promise.resolve(fatura);
    if (url.includes('faturas-referencia')) return refs instanceof Error ? Promise.reject(refs) : Promise.resolve(refs);
    return Promise.resolve([{ id: 'a', nome: 'Nubank conta', ativa: true }, { id: 'b', nome: 'Velha', ativa: false }]);
  });
}
const voltar = vi.fn();
const mudou = vi.fn();
const montar = async (mes = 11) => {
  render(<FaturaCartaoNovo cartao={CARTAO} mes={mes} ano={2026} onVoltar={voltar} onCartaoMudou={mudou} />);
  await act(async () => { for (let i = 0; i < 4; i++) await Promise.resolve(); });
};
beforeEach(() => {
  get.mockReset(); post.mockReset(); del.mockReset(); del.mockResolvedValue({}); put.mockReset(); sucesso.mockReset(); erro.mockReset(); voltar.mockReset(); mudou.mockReset();
  post.mockResolvedValue({});
  vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date(2026, 11, 29, 10));
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('FaturaCartaoNovo', () => {
  it('mostra o total, o vencimento, a situação e as compras (com juros do rotativo)', async () => {
    respostas(FATURA);
    await montar();
    expect(get).toHaveBeenCalledWith('/api/financeiro/cartoes/c1/fatura?ano=2026&mes=12');
    expect(document.querySelector('.fn-fatura-datas')?.textContent).toMatch(/Fecha em 5 dez · vence em 12 dez · paga com Nubank conta/);
    expect(screen.getByText('Vencida há 17 dias')).toBeTruthy();
    expect(screen.getByText('Compras da fatura · 2')).toBeTruthy();
    expect(screen.getByText('Mercado')).toBeTruthy();
    expect(screen.getByLabelText('Parcela 1 de 2').textContent).toBe('1/2');
    expect(screen.getByText('📝 semana')).toBeTruthy();
    expect(screen.getByText(/Juros do rotativo/)).toBeTruthy();
  });

  it('o botão voltar leva à lista de cartões', async () => {
    respostas(FATURA);
    await montar();
    fireEvent.click(screen.getByText('Cartões'));
    expect(voltar).toHaveBeenCalled();
  });

  it('fatura sem compras mostra um aviso', async () => {
    respostas({ ...FATURA, total: 0, itens: [] });
    await montar();
    expect(screen.getByText('Nenhuma compra nesta fatura.')).toBeTruthy();
    expect(screen.queryByText('Pagar fatura')).toBeNull();
  });

  it('se a fatura falhar, avisa', async () => {
    respostas(new Error('x'));
    await montar();
    expect(screen.getByRole('alert').textContent).toMatch(/fatura/);
  });

  it('paga a fatura inteira na conta e na data escolhidas', async () => {
    respostas(FATURA);
    await montar();
    fireEvent.click(screen.getByText('Pagar fatura'));
    expect(screen.getByRole('dialog', { name: 'Pagar fatura' })).toBeTruthy();
    expect(screen.queryByText('Velha')).toBeNull();
    fireEvent.change(screen.getByLabelText('Data do pagamento'), { target: { value: '2026-12-20' } });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Confirmar pagamento' })); await Promise.resolve(); await Promise.resolve(); });
    expect(post).toHaveBeenCalledWith('/api/financeiro/cartoes/c1/fatura/pagamento?ano=2026&mes=12',
      { modo: 'total', contaBancariaId: 'a', dataPagamento: '2026-12-20', naoAfetaSaldo: false });
    expect(sucesso).toHaveBeenCalledWith('Fatura paga!');
  });

  it('sem conta escolhida não afeta o saldo de nenhuma conta', async () => {
    respostas(FATURA);
    await montar();
    fireEvent.click(screen.getByText('Pagar fatura'));
    fireEvent.change(screen.getByLabelText('Pagar com a conta'), { target: { value: '' } });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Confirmar pagamento' })); await Promise.resolve(); await Promise.resolve(); });
    expect(post.mock.calls[0][1]).toMatchObject({ contaBancariaId: null, naoAfetaSaldo: true });
  });

  it('mostra o erro se o pagamento falhar e mantém a janela aberta', async () => {
    respostas(FATURA);
    post.mockRejectedValue(new Error('Saldo insuficiente'));
    await montar();
    fireEvent.click(screen.getByText('Pagar fatura'));
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Confirmar pagamento' })); await Promise.resolve(); await Promise.resolve(); });
    expect(erro).toHaveBeenCalledWith('Saldo insuficiente');
    expect(screen.getByRole('dialog', { name: 'Pagar fatura' })).toBeTruthy();
  });

  it('fechar a janela de pagar não paga nada', async () => {
    respostas(FATURA);
    await montar();
    fireEvent.click(screen.getByText('Pagar fatura'));
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Pagar fatura' })).getByText('Cancelar'));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(post).not.toHaveBeenCalled();
  });

  it('fatura ainda aberta (futura) não pode ser paga', async () => {
    respostas({ ...FATURA, vencimento: '2027-01-12T00:00:00' });
    render(<FaturaCartaoNovo cartao={CARTAO} mes={0} ano={2027} onVoltar={voltar} onCartaoMudou={mudou} />);
    await act(async () => { for (let i = 0; i < 4; i++) await Promise.resolve(); });
    expect(screen.getByText(/ainda está aberta/)).toBeTruthy();
    expect(screen.queryByText('Pagar fatura')).toBeNull();
  });

  it('fatura paga pode ter o pagamento desfeito, com confirmação', async () => {
    respostas({ ...FATURA, status: 'pago' });
    await montar();
    fireEvent.click(screen.getByText('Desfazer pagamento'));
    fireEvent.click(screen.getByText('Cancelar'));
    expect(post).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText('Desfazer pagamento'));
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Desfazer' })); await Promise.resolve(); await Promise.resolve(); });
    expect(post).toHaveBeenCalledWith('/api/financeiro/cartoes/c1/fatura/pagamento?ano=2026&mes=12', { modo: 'desfazer' });
    expect(sucesso).toHaveBeenCalledWith('Pagamento desfeito.');
  });

  it('mostra o que já foi adiantado e quanto falta', async () => {
    respostas({ ...FATURA, status: 'parcial', totalAntecipado: 100, restante: 200 });
    await montar();
    expect(screen.getByText(/Já adiantado.*100,00.*falta.*200,00/)).toBeTruthy();
    expect(screen.getByText('Paga em parte · Vencida há 17 dias')).toBeTruthy();
  });

  it('sem referências do servidor, usa o mês de hoje como limite', async () => {
    respostas(FATURA, new Error('x'));
    await montar();
    expect(screen.getByText('Pagar fatura')).toBeTruthy();
  });

  it('ao sair da tela não atualiza mais nada', async () => {
    respostas(FATURA);
    const r = render(<FaturaCartaoNovo cartao={CARTAO} mes={11} ano={2026} onVoltar={voltar} onCartaoMudou={mudou} />);
    r.unmount();
    await act(async () => { await Promise.resolve(); });
    expect(get).toHaveBeenCalled();
  });
});

describe('FaturaCartaoNovo · outros jeitos de pagar e adiantar', () => {
  const tecla = (t: string) => fireEvent.click(screen.getByLabelText(t));
  const confirmar = async (nome: string | RegExp) => { await act(async () => { fireEvent.click(screen.getByRole('button', { name: nome })); await Promise.resolve(); await Promise.resolve(); }); };

  it('paga só uma parte; o resto vai para a próxima fatura', async () => {
    respostas(FATURA);
    await montar();
    fireEvent.click(screen.getByText('Pagar fatura'));
    fireEvent.click(screen.getByRole('tab', { name: 'Parte' }));
    fireEvent.click(screen.getByLabelText('Quanto vai pagar agora'));
    tecla('1'); tecla('0'); tecla('0'); tecla('Confirmar');
    await confirmar('Confirmar pagamento');
    expect(post).toHaveBeenCalledWith('/api/financeiro/cartoes/c1/fatura/pagamento?ano=2026&mes=12',
      expect.objectContaining({ modo: 'parcial', valorPago: 100, contaBancariaId: 'a', naoAfetaSaldo: false }));
    expect(sucesso).toHaveBeenCalledWith('Pagamento parcial registrado!');
  });

  it('a janela mostra o cartão, o mês, o vencimento e o valor; juros só aparece no pagamento total', async () => {
    respostas(FATURA);
    await montar();
    fireEvent.click(screen.getByText('Pagar fatura'));
    const janela = screen.getByRole('dialog', { name: 'Pagar fatura' });
    expect(within(janela).getByText('Nubank · dez 2026 · venceu em 12 dez.')).toBeTruthy();
    expect(within(janela).getByLabelText('Valor da fatura').textContent).toMatch(/R\$\s300,00/);
    expect(within(janela).getByLabelText('Juros / multa (R$)')).toBeTruthy();
    fireEvent.click(within(janela).getByRole('tab', { name: 'Parte' }));
    expect(within(janela).queryByLabelText('Juros / multa (R$)')).toBeNull();
    fireEvent.click(within(janela).getByRole('tab', { name: 'Parcelar' }));
    expect(within(janela).queryByLabelText('Juros / multa (R$)')).toBeNull();
  });

  it('total com juros: manda o valor dos juros e avisa quanto sai no total', async () => {
    respostas(FATURA);
    await montar();
    fireEvent.click(screen.getByText('Pagar fatura'));
    fireEvent.click(screen.getByLabelText('Juros / multa (R$)'));
    tecla('1'); tecla('2'); tecla('Confirmar');
    expect(screen.getByText(/Os juros entram como uma despesa à parte/).textContent).toMatch(/R\$\s312,00/);
    await confirmar('Confirmar pagamento');
    expect(post).toHaveBeenCalledWith('/api/financeiro/cartoes/c1/fatura/pagamento?ano=2026&mes=12',
      { modo: 'total', juros: 12, contaBancariaId: 'a', dataPagamento: expect.any(String), naoAfetaSaldo: false });
  });

  it('parcial: pagar o valor todo pede para usar "Pagar tudo"', async () => {
    respostas(FATURA);
    await montar();
    fireEvent.click(screen.getByText('Pagar fatura'));
    fireEvent.click(screen.getByRole('tab', { name: 'Parte' }));
    await confirmar('Confirmar pagamento');
    expect(screen.getByRole('alert').textContent).toMatch(/quanto/);
    fireEvent.click(screen.getByLabelText('Quanto vai pagar agora'));
    tecla('3'); tecla('0'); tecla('0'); tecla('Confirmar');
    await confirmar('Confirmar pagamento');
    expect(screen.getByRole('alert').textContent).toMatch(/Pagar tudo/);
    expect(post).not.toHaveBeenCalled();
  });

  it('parcela o saldo com entrada', async () => {
    respostas(FATURA);
    await montar();
    fireEvent.click(screen.getByText('Pagar fatura'));
    fireEvent.click(screen.getByRole('tab', { name: 'Parcelar' }));
    fireEvent.click(screen.getByLabelText('Entrada (opcional)'));
    tecla('5'); tecla('0'); tecla('Confirmar');
    fireEvent.change(screen.getByLabelText('Parcelas'), { target: { value: '5' } });
    expect(screen.getByText(/Sobram R\$\s250,00 · cerca de R\$\s50,00 por parcela/)).toBeTruthy();
    await confirmar('Confirmar parcelamento');
    expect(post.mock.calls[0][1]).toMatchObject({ modo: 'parcelado', totalParcelas: 5, valorEntrada: 50, primeiraParcela: null });
    expect(sucesso).toHaveBeenCalledWith('Fatura parcelada!');
  });

  it('sem conta, o pagamento não mexe no saldo de nenhuma conta', async () => {
    respostas(FATURA);
    await montar();
    fireEvent.click(screen.getByText('Pagar fatura'));
    fireEvent.change(screen.getByLabelText('Pagar com a conta'), { target: { value: '' } });
    await confirmar('Confirmar pagamento');
    expect(post.mock.calls[0][1]).toMatchObject({ contaBancariaId: null, naoAfetaSaldo: true });
  });

  it('adianta um pagamento antes da fatura fechar', async () => {
    respostas(FATURA);
    await montar();
    fireEvent.click(screen.getByText('Adiantar pagamento'));
    fireEvent.click(screen.getByLabelText('Valor'));
    tecla('8'); tecla('0'); tecla('Confirmar');
    fireEvent.change(screen.getByLabelText('Observação (opcional)'), { target: { value: 'sobrou' } });
    await confirmar('Adiantar');
    expect(post).toHaveBeenCalledWith('/api/financeiro/cartoes/c1/fatura/antecipado?ano=2026&mes=12', { valor: 80, data: '2026-12-29', contaBancariaId: 'a', observacao: 'sobrou' });
    expect(sucesso).toHaveBeenCalledWith('Pagamento antecipado registrado!');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('adiantar: avisa o que falta e o erro do servidor', async () => {
    respostas(FATURA);
    post.mockRejectedValue(new Error('Saldo insuficiente'));
    await montar();
    fireEvent.click(screen.getByText('Adiantar pagamento'));
    await confirmar('Adiantar');
    expect(screen.getByRole('alert').textContent).toBe('Informe o valor.');
    fireEvent.click(screen.getByLabelText('Valor'));
    tecla('1'); tecla('Confirmar');
    await confirmar('Adiantar');
    expect(erro).toHaveBeenCalledWith('Saldo insuficiente');
    fireEvent.click(screen.getByLabelText('Fechar'));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('fatura ainda aberta também pode receber adiantamento', async () => {
    respostas({ ...FATURA, vencimento: '2027-01-12T00:00:00' });
    render(<FaturaCartaoNovo cartao={CARTAO} mes={0} ano={2027} onVoltar={voltar} onCartaoMudou={mudou} />);
    await act(async () => { for (let i = 0; i < 4; i++) await Promise.resolve(); });
    expect(screen.getByText('Adiantar pagamento')).toBeTruthy();
    expect(screen.queryByText('Pagar fatura')).toBeNull();
  });

  it('fatura paga não oferece adiantar', async () => {
    respostas({ ...FATURA, status: 'pago' });
    await montar();
    expect(screen.queryByText('Adiantar pagamento')).toBeNull();
  });

  it('lista os adiantamentos e remove um', async () => {
    respostas({ ...FATURA, status: 'parcial', antecipados: [{ id: 'x1', valor: 60, data: '2026-12-05T00:00:00', observacao: 'pix' }, { id: 'x2', valor: 40, data: '2026-12-06T00:00:00', observacao: null }] });
    await montar();
    expect(screen.getByText('Adiantados')).toBeTruthy();
    expect(screen.getByText('05/12 · pix')).toBeTruthy();
    await act(async () => { fireEvent.click(screen.getByLabelText(/Remover adiantamento de R\$\s60,00/)); await Promise.resolve(); await Promise.resolve(); });
    expect(del).toHaveBeenCalledWith('/api/financeiro/cartoes/fatura/antecipado/x1');
    expect(sucesso).toHaveBeenCalledWith('Adiantamento removido.');
  });

  it('se remover falhar, mostra o erro', async () => {
    respostas({ ...FATURA, antecipados: [{ id: 'x1', valor: 60, data: '2026-12-05T00:00:00', observacao: null }] });
    del.mockRejectedValue(new Error('Não encontrado'));
    await montar();
    await act(async () => { fireEvent.click(screen.getByLabelText(/Remover adiantamento/)); await Promise.resolve(); await Promise.resolve(); });
    expect(erro).toHaveBeenCalledWith('Não encontrado');
  });
});

describe('FaturaCartaoNovo · compras e cartão', () => {
  const tecla = (t: string) => fireEvent.click(screen.getByLabelText(t));
  const clicar = async (nome: string | RegExp) => { await act(async () => { fireEvent.click(screen.getByRole('button', { name: nome })); await Promise.resolve(); await Promise.resolve(); }); };

  it('só compras de verdade abrem as ações; juros do rotativo não', async () => {
    respostas(FATURA);
    await montar();
    expect(screen.getByRole('button', { name: /Mercado/ })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Juros/ })).toBeNull();
    expect(screen.getByText('Juros')).toBeTruthy();
  });

  it('lança uma compra e a fatura busca de novo', async () => {
    respostas(FATURA);
    get.mockImplementation((url: string) => {
      if (url.includes('/fatura?')) return Promise.resolve(FATURA);
      if (url.includes('categorias')) return Promise.resolve([{ id: 'k1', nome: 'Casa', tipo: 'pagar', icone: null }]);
      if (url.includes('faturas-referencia')) return Promise.resolve(REFS);
      return Promise.resolve([]);
    });
    await montar();
    fireEvent.click(screen.getByText('+ Compra'));
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });
    fireEvent.click(screen.getByLabelText(/^Valor/));
    tecla('9'); tecla('Confirmar');
    fireEvent.change(screen.getByLabelText('Descrição'), { target: { value: 'Café' } });
    fireEvent.change(screen.getByLabelText('Categoria'), { target: { value: 'k1' } });
    const antes = get.mock.calls.filter(c => String(c[0]).includes('/fatura?')).length;
    await clicar('Salvar');
    expect(post).toHaveBeenCalledWith('/api/financeiro/cartoes/c1/lancamentos', expect.objectContaining({ descricao: 'Café', valor: 9, categoriaId: 'k1' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(get.mock.calls.filter(c => String(c[0]).includes('/fatura?')).length).toBe(antes + 1);
  });

  it('tocar numa compra abre as ações e excluir busca a fatura de novo', async () => {
    respostas(FATURA);
    await montar();
    fireEvent.click(screen.getByRole('button', { name: /Mercado/ }));
    expect(screen.getByRole('dialog', { name: /Compra: Mercado/ })).toBeTruthy();
    const antes = get.mock.calls.filter(c => String(c[0]).includes('/fatura?')).length;
    await clicar('Excluir compra');
    await clicar(/^(Excluir|Só esta)$/);
    expect(del).toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(get.mock.calls.filter(c => String(c[0]).includes('/fatura?')).length).toBe(antes + 1);
  });

  it('o lápis edita o cartão e avisa a lista', async () => {
    respostas(FATURA);
    put.mockResolvedValue({});
    await montar();
    fireEvent.click(screen.getByLabelText('Editar cartão'));
    expect((screen.getByLabelText('Nome') as HTMLInputElement).value).toBe('Nubank');
    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'Roxinho' } });
    await clicar('Salvar');
    expect(put).toHaveBeenCalledWith('/api/financeiro/cartoes/c1', expect.objectContaining({ nome: 'Roxinho', bandeira: 'visa' }));
    expect(mudou).toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('fechar as janelas não muda nada', async () => {
    respostas(FATURA);
    await montar();
    fireEvent.click(screen.getByLabelText('Editar cartão'));
    fireEvent.click(screen.getByLabelText('Fechar'));
    fireEvent.click(screen.getByText('+ Compra'));
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    fireEvent.click(screen.getByRole('button', { name: /Mercado/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(post).not.toHaveBeenCalled();
    expect(mudou).not.toHaveBeenCalled();
  });
});



describe('FaturaCartaoNovo · visual do protótipo', () => {
  it('o topo é o cartão na cor do banco, com bandeira, valor, situação e limite usado e disponível', async () => {
    respostas(FATURA);
    render(<FaturaCartaoNovo cartao={{ ...CARTAO, bandeira: 'mastercard' }} mes={11} ano={2026} resumo={{ usado: 250, disponivel: 750, qtdCompras: 2, status: 'ok' }} bancoDaConta="santander" onVoltar={voltar} onCartaoMudou={mudou} />);
    await act(async () => { for (let i = 0; i < 4; i++) await Promise.resolve(); });
    const topo = screen.getByLabelText('Fatura do mês');
    expect(topo.textContent).toMatch(/NubankMASTERCARDFatura de dezembro/);
    expect(topo.textContent).toMatch(/Usado R\$\s250,00/);
    expect(topo.textContent).toMatch(/Disponível R\$\s750,00/);
    expect((topo.querySelector('.fn-cartao') as HTMLElement).style.background).toContain('#8A05BE');   // pelo nome, não pelo banco da conta
  });

  it('fatura paga: mostra a data, a conta e o botão de desfazer', async () => {
    respostas({ ...FATURA, status: 'pago', pagoEm: '2026-12-12T10:00:00' });
    await montar();
    expect(screen.getByText('✓ Paga em 12 dez')).toBeTruthy();
    expect(screen.getByText(/Fatura paga em 12 dez 2026 com Nubank conta \(R\$\s300,00\)\. Virou uma movimentação da conta\./)).toBeTruthy();
    expect(screen.getByRole('button', { name: /Desfazer pagamento/ })).toBeTruthy();
  });

  it('as compras vêm agrupadas por dia, com o total do dia e o ícone da categoria', async () => {
    get.mockImplementation((url: string) => {
      if (url.includes('/fatura?')) return Promise.resolve({ ...FATURA, itens: [
        { id: 'i1', descricao: 'Farmácia', valor: 64.9, dataCompra: '2026-12-02T00:00:00', categoriaNome: 'Saúde', categoriaId: 'k1', observacao: null, numeroParcela: null, totalParcelas: null },
        { id: 'i2', descricao: 'Café', valor: 10, dataCompra: '2026-12-02T00:00:00', categoriaNome: 'Saúde', categoriaId: 'k1', observacao: null, numeroParcela: null, totalParcelas: null },
        { id: 'i3', descricao: 'Mercado', valor: 312.4, dataCompra: '2026-11-28T00:00:00', categoriaNome: 'Casa', categoriaId: null, observacao: null, numeroParcela: null, totalParcelas: null }] });
      if (url.includes('categorias')) return Promise.resolve([{ id: 'k1', nome: 'Saúde', icone: '💊' }, { id: 'k2', nome: 'Casa', icone: '🏠' }]);
      if (url.includes('referencia')) return Promise.resolve(REFS);
      return Promise.resolve([]);
    });
    await montar();
    const dias = screen.getAllByRole('region').map(r => r.getAttribute('aria-label')).filter(l => l !== 'Fatura do mês');
    expect(dias).toEqual(['quarta-feira, 2 de dez', 'sábado, 28 de nov']);
    expect(screen.getAllByText('💊')).toHaveLength(2);
    expect(screen.getByText('🏠')).toBeTruthy();
    expect(screen.getByText(/−R\$\s74,90/)).toBeTruthy();
  });

  it('juros do rotativo e parcelamento da fatura têm ícone próprio', async () => {
    respostas({ ...FATURA, parcelasFinanciamento: [{ id: 'p', descricao: 'Parcelamento', valor: 50, vencimento: '2026-12-10T00:00:00', observacao: null, numeroParcela: 1, totalParcelas: 3 }] });
    await montar();
    expect(screen.getByText('%')).toBeTruthy();
    expect(screen.getByText('🏦')).toBeTruthy();
  });

  it('o Editar do cartão fica na linha das datas', async () => {
    respostas(FATURA);
    await montar();
    fireEvent.click(screen.getByText('✎ Editar'));
    expect(screen.getByRole('dialog')).toBeTruthy();
  });

  it('mostra as tags de cada compra', async () => {
    respostas({ ...FATURA, itens: [{ ...FATURA.itens[0], tags: ['casa', 'obra'] }] });
    await montar();
    expect(screen.getByText('#casa')).toBeTruthy();
    expect(screen.getByText('#obra')).toBeTruthy();
  });
});
