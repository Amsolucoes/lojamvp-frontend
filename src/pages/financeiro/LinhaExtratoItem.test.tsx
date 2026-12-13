// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { candidato, linhaExtrato } from './__fixtures__/conciliacao';
import { LinhaExtratoItem, type EscolhaMostrada } from './LinhaExtratoItem';

afterEach(cleanup);

const escolhaSugerida: EscolhaMostrada = { lancamentoId: 'lanc-1', descricao: 'Aluguel da loja', valor: 1200, vencimento: '2026-12-02T12:00:00Z', motivo: 'mesmo valor, vence 1 dia antes', doUsuario: false };

function montar(over: Partial<React.ComponentProps<typeof LinhaExtratoItem>> = {}) {
  const props = {
    linha: linhaExtrato(), escolha: escolhaSugerida, selecionada: false, ocupada: false,
    onSelecionar: vi.fn(), onConfirmar: vi.fn(), onUsarCandidato: vi.fn(), onOutra: vi.fn(), onCriar: vi.fn(), onJaLancado: vi.fn(), onIgnorar: vi.fn(), onDesfazer: vi.fn(), ...over,
  };
  render(<LinhaExtratoItem {...props} />);
  return props;
}

describe('LinhaExtratoItem — pendente', () => {
  it('mostra data, descrição, valor de saída em vermelho e a sugestão com o motivo', () => {
    montar();

    expect(screen.getByText('03/12/2026')).toBeTruthy();
    expect(screen.getByText('ALUGUEL LOJA IMOBILIÁRIA')).toBeTruthy();
    const valor = screen.getByText('− R$ 1.200,00');
    expect(valor.className).toContain('saida');
    expect(screen.getByText('Parece com: Aluguel da loja — R$ 1.200,00 — vence 02/12')).toBeTruthy();
    expect(screen.getByText('mesmo valor, vence 1 dia antes')).toBeTruthy();
  });

  it('entrada aparece em verde com sinal de mais', () => {
    montar({ linha: linhaExtrato({ valor: 350.75, descricao: 'PIX RECEBIDO' }), escolha: null });
    expect(screen.getByText('+ R$ 350,75').className).toContain('entrada');
  });

  it('a data não muda de dia mesmo vindo à meia-noite UTC (fuso de Campo Grande)', () => {
    montar({ linha: linhaExtrato({ data: '2026-12-03T00:00:00Z' }) });
    expect(screen.getByText('03/12/2026')).toBeTruthy();
  });

  it('cada botão chama a sua ação, e nada é chamado antes do clique', () => {
    const p = montar();
    expect(p.onConfirmar).not.toHaveBeenCalled();

    fireEvent.click(screen.getByText('Confirmar'));
    fireEvent.click(screen.getByText('Outra conta…'));
    fireEvent.click(screen.getByText('Criar lançamento'));
    fireEvent.click(screen.getByText('Já lançado'));
    fireEvent.click(screen.getByText('Ignorar'));

    expect(p.onConfirmar).toHaveBeenCalledOnce();
    expect(p.onOutra).toHaveBeenCalledOnce();
    expect(p.onCriar).toHaveBeenCalledOnce();
    expect(p.onJaLancado).toHaveBeenCalledOnce();
    expect(p.onIgnorar).toHaveBeenCalledOnce();
  });

  it('sem conta escolhida não dá para confirmar nem selecionar para o lote', () => {
    montar({ escolha: null, linha: linhaExtrato({ sugestao: null }) });
    expect((screen.getByText('Confirmar') as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByLabelText('Selecionar ALUGUEL LOJA IMOBILIÁRIA') as HTMLInputElement).disabled).toBe(true);
    expect(screen.getByText('Nenhuma conta parecida encontrada.')).toBeTruthy();
  });

  it('marcar a caixinha avisa o pai', () => {
    const p = montar();
    fireEvent.click(screen.getByLabelText('Selecionar ALUGUEL LOJA IMOBILIÁRIA'));
    expect(p.onSelecionar).toHaveBeenCalledWith(true);
  });

  it('dica de fatura de cartão aparece em destaque', () => {
    montar({ escolha: null, linha: linhaExtrato({ descricao: 'PAGAMENTO FATURA', sugestao: { candidatos: [], jaLancado: null, dica: 'fatura_cartao', textoDica: 'Parece pagamento de fatura de cartão', ambigua: false } }) });
    expect(screen.getByText(/Parece pagamento de fatura de cartão/)).toBeTruthy();
    expect(screen.getByText(/crie o lançamento ou ignore/)).toBeTruthy();
  });

  it('empate mostra o aviso e as alternativas para "Usar esta"', () => {
    const outro = candidato({ lancamentoId: 'lanc-2', descricao: 'Parcela B', valor: 1200 });
    const p = montar({ escolha: null, linha: linhaExtrato({ sugestao: { candidatos: [candidato(), outro], jaLancado: null, dica: null, textoDica: null, ambigua: true } }) });

    expect(screen.getByText(/mais de uma conta igualmente parecida/)).toBeTruthy();
    fireEvent.click(screen.getAllByText('Usar esta')[1]);

    expect(p.onUsarCandidato).toHaveBeenCalledWith(expect.objectContaining({ lancamentoId: 'lanc-2' }));
  });

  it('valor diferente avisa que o lançamento mantém o valor dele', () => {
    montar({ escolha: { ...escolhaSugerida, valor: 1199.5, valorDiferente: true } });
    expect(screen.getByText(/O lançamento continua com o valor dele/)).toBeTruthy();
  });

  it('já lançado mostra o aviso com o motivo', () => {
    montar({ linha: linhaExtrato({ sugestao: { candidatos: [], jaLancado: candidato({ descricao: 'Fornecedor Silva', valor: 250, motivo: 'já existe um lançamento pago do mesmo valor, 1 dia antes' }), dica: null, textoDica: null, ambigua: false } }), escolha: null });
    expect(screen.getByText(/Já lançado\? Fornecedor Silva — R\$ 250,00/)).toBeTruthy();
  });

  it('escolha feita pelo usuário em "Outra conta…" é identificada', () => {
    montar({ escolha: { ...escolhaSugerida, descricao: 'Seguro anual', doUsuario: true, motivo: undefined } });
    expect(screen.getByText('Seguro anual')).toBeTruthy();
    expect(screen.getByText(/Você escolheu:/)).toBeTruthy();
  });

  it('enquanto outra ação roda, os botões ficam desligados', () => {
    montar({ ocupada: true });
    for (const t of ['Confirmar', 'Outra conta…', 'Criar lançamento', 'Já lançado', 'Ignorar']) expect((screen.getByText(t) as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('LinhaExtratoItem — decidida', () => {
  const decidida = (o = {}) => linhaExtrato({
    status: 'conciliada', decisao: 'pagou', lancamentoId: 'lanc-1', sugestao: null, decididoPorNome: 'Dono',
    lancamento: { id: 'lanc-1', tipo: 'pagar', status: 'pago', descricao: 'Aluguel da loja', valor: 1200, vencimento: '2026-12-02T12:00:00Z', contaBancariaId: 'conta-1', contaNome: 'Santander' }, ...o,
  });

  it('mostra o que foi feito, o lançamento ligado e quem decidiu, com o botão Desfazer', () => {
    const p = montar({ linha: decidida(), escolha: null });

    expect(screen.getByText('Conciliada')).toBeTruthy();
    expect(screen.getByText(/Confirmada com um lançamento/)).toBeTruthy();
    expect(screen.getByText('Aluguel da loja')).toBeTruthy();
    expect(screen.getByText(/por Dono/)).toBeTruthy();
    expect(screen.queryByText('Confirmar')).toBeNull();
    fireEvent.click(screen.getByText('Desfazer'));
    expect(p.onDesfazer).toHaveBeenCalledOnce();
  });

  it('lançamento excluído depois é avisado', () => {
    montar({ linha: decidida({ lancamento: null }), escolha: null });
    expect(screen.getByText(/o lançamento ligado foi excluído/)).toBeTruthy();
  });

  it('criada e ignorada têm o rótulo certo', () => {
    montar({ linha: linhaExtrato({ status: 'ignorada', decisao: 'ignorou', sugestao: null }), escolha: null });
    expect(screen.getByText('Ignorada', { selector: 'span.badge' })).toBeTruthy();
  });
});
