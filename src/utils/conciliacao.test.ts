import { describe, expect, it } from 'vitest';
import {
  ACEITA_EXTRATO, categoriasParaLinha, contagemDasAbas, dataBr, dataCurta, ehEntrada, erroDoArquivoExtrato, escolhaDaLinha, escolhaPadrao, montarPedidoDoLote,
  montarQueryLinhas, periodoAtual, periodoRapido, periodoTexto, podeSelecionar, resumoDoLote, resumoDaImportacao, textoDaSugestao, valorBr, valorComSinal,
  type Candidato, type LinhaExtrato, type ResultadoImportacao,
  cartoesAtivos, contasParaTransferencia, diaDaLinha, erroDaDataDoLancamento, erroDoPagamentoDeFatura, nomeDoMes, parcelaDoFinanciamento, pedidoDePagarFatura,
  pedidoDeTransferencia, restanteAParcelar, rotuloDaDecisao, textoDoCartaoSugerido, type PrevisaoFatura,
} from './conciliacao';

const cand = (o: Partial<Candidato> = {}): Candidato => ({
  lancamentoId: 'l1', descricao: 'Aluguel', valor: 1200, vencimento: '2026-12-05T12:00:00Z', pontos: 150, motivo: 'mesmo valor, vence 2 dias antes', valorDiferente: false, ...o,
});

const linha = (o: Partial<LinhaExtrato> = {}): LinhaExtrato => ({
  id: 'x1', importacaoId: 'i1', contaBancariaId: 'c1', data: '2026-12-03T12:00:00Z', valor: -1200, descricao: 'ALUGUEL', tipo: 'DEBIT', status: 'pendente', decisao: null,
  lancamentoId: null, lancamento: null, sugestao: { candidatos: [cand()], jaLancado: null, dica: null, textoDica: null, ambigua: false }, decididoEm: null, decididoPorNome: null, ...o,
});

describe('datas (nunca passam pelo fuso)', () => {
  it('lê o dia direto do texto, sem deslocar para o dia anterior ou seguinte', () => {
    expect(dataBr('2026-12-03T12:00:00Z')).toBe('03/12/2026');
    expect(dataBr('2026-12-03T00:00:00Z')).toBe('03/12/2026');   // new Date() em Campo Grande (UTC-4) viraria 02/12
    expect(dataBr('2026-12-03T23:59:59Z')).toBe('03/12/2026');
    expect(dataCurta('2026-01-09T12:00:00Z')).toBe('09/01');
  });
  it('texto inválido vira vazio', () => {
    expect(dataBr('')).toBe('');
    expect(dataBr(undefined)).toBe('');
    expect(dataBr('ontem')).toBe('');
    expect(dataCurta(null)).toBe('');
  });
  it('período', () => {
    expect(periodoTexto('2026-12-01T12:00:00Z', '2026-12-10T12:00:00Z')).toBe('01/12 a 10/12');
    expect(periodoTexto('2026-12-01T12:00:00Z', null)).toBe('a partir de 01/12');
    expect(periodoTexto(null, '2026-12-10T12:00:00Z')).toBe('até 10/12');
    expect(periodoTexto(null, null)).toBe('');
  });
});

describe('valores', () => {
  it('formata em reais e com sinal', () => {
    expect(valorBr(1234.5)).toBe('R$ 1.234,50');
    expect(valorBr(-0.99)).toBe('-R$ 0,99');
    expect(valorComSinal(-1200)).toBe('− R$ 1.200,00');
    expect(valorComSinal(350.75)).toBe('+ R$ 350,75');
  });
  it('entrada é positivo, saída é negativo', () => {
    expect(ehEntrada(10)).toBe(true);
    expect(ehEntrada(-10)).toBe(false);
  });
});

describe('importação', () => {
  const r = (o: Partial<ResultadoImportacao> = {}): ResultadoImportacao => ({
    importacaoId: 'i', nomeArquivo: 'e.ofx', periodoInicio: '2026-12-01T12:00:00Z', periodoFim: '2026-12-10T12:00:00Z', qtdLinhas: 5, qtdNovas: 3, qtdDuplicadas: 2,
    arquivoJaImportado: false, saldoFinal: null, dataSaldoFinal: null, ...o,
  });

  it('mostra novas, já importadas e o período', () => {
    expect(resumoDaImportacao(r()).texto).toBe('3 linhas novas, 2 já importadas antes (ignoradas), período 01/12 a 10/12');
  });
  it('singular e zero', () => {
    expect(resumoDaImportacao(r({ qtdNovas: 1, qtdDuplicadas: 1 })).texto).toBe('1 linha nova, 1 já importada antes (ignorada), período 01/12 a 10/12');
    expect(resumoDaImportacao(r({ qtdNovas: 0, qtdDuplicadas: 5 })).texto).toBe('0 linhas novas, 5 já importadas antes (ignoradas), período 01/12 a 10/12');
  });
  it('sem período no arquivo não escreve "período"', () => {
    expect(resumoDaImportacao(r({ periodoInicio: null, periodoFim: null })).texto).toBe('3 linhas novas, 2 já importadas antes (ignoradas)');
  });
  it('avisa quando o arquivo inteiro já tinha sido importado', () => {
    expect(resumoDaImportacao(r()).aviso).toBeNull();
    expect(resumoDaImportacao(r({ arquivoJaImportado: true, qtdNovas: 0, qtdDuplicadas: 5 })).aviso).toBe('Este arquivo já foi importado antes. Nada de novo foi adicionado.');
    expect(resumoDaImportacao(r({ arquivoJaImportado: true, qtdNovas: 2 })).aviso).toBe('Este arquivo já foi importado antes, mas trouxe 2 linhas que ainda não estavam aqui.');
  });
});

describe('arquivo do extrato', () => {
  it('aceita OFX, QFX, CSV e XLSX em qualquer caixa', () => {
    for (const nome of ['extrato.ofx', 'EXTRATO.OFX', 'extrato.qfx', 'extrato_08-12-2026_a_14-12-2026_ABC.csv', 'Extrato.CSV', 'extrato.xlsx', 'EXTRATO.XLSX']) {
      expect(erroDoArquivoExtrato(nome, 1000), nome).toBeNull();
    }
  });
  it('recusa sem arquivo, vazio e grande demais', () => {
    expect(erroDoArquivoExtrato(null, 0)).toBe('Escolha o arquivo do extrato (OFX, CSV ou Excel).');
    expect(erroDoArquivoExtrato('e.csv', 0)).toBe('O arquivo está vazio.');
    expect(erroDoArquivoExtrato('e.xlsx', 2 * 1024 * 1024 + 1)).toBe('O arquivo é grande demais (máximo de 2 MB). Baixe um período menor do extrato.');
    expect(erroDoArquivoExtrato('e.csv', 2 * 1024 * 1024)).toBeNull();
  });
  it('PDF e Excel antigo têm mensagem própria; outros formatos pedem OFX, CSV ou Excel', () => {
    expect(erroDoArquivoExtrato('extrato.pdf', 1000)).toContain('PDF não dá para importar');
    expect(erroDoArquivoExtrato('extrato.xls', 1000)).toContain('.xls');
    expect(erroDoArquivoExtrato('extrato.txt', 1000)).toBe('Escolha um arquivo do extrato em OFX, CSV ou Excel (.xlsx).');
  });
  it('a lista do campo de arquivo bate com o que é aceito', () => {
    expect(ACEITA_EXTRATO).toBe('.ofx,.qfx,.csv,.xlsx');
  });
});

describe('sugestão', () => {
  it('texto do "parece com"', () => {
    expect(textoDaSugestao(cand())).toBe('Parece com: Aluguel — R$ 1.200,00 — vence 05/12');
  });

  it('só escolhe sozinho um candidato forte, sem empate e sem dica', () => {
    expect(escolhaPadrao(linha())).toBe('l1');
    expect(escolhaPadrao(linha({ sugestao: { candidatos: [cand({ valorDiferente: true })], jaLancado: null, dica: null, textoDica: null, ambigua: false } }))).toBeNull();
    expect(escolhaPadrao(linha({ sugestao: { candidatos: [cand(), cand({ lancamentoId: 'l2' })], jaLancado: null, dica: null, textoDica: null, ambigua: true } }))).toBeNull();
    expect(escolhaPadrao(linha({ sugestao: { candidatos: [], jaLancado: null, dica: null, textoDica: null, ambigua: false } }))).toBeNull();
    expect(escolhaPadrao(linha({ sugestao: null }))).toBeNull();
    expect(escolhaPadrao(linha({ status: 'conciliada' }))).toBeNull();
  });

  it('a escolha do usuário vale mais que a sugestão', () => {
    expect(escolhaDaLinha(linha(), {})).toBe('l1');
    expect(escolhaDaLinha(linha(), { x1: 'outro' })).toBe('outro');
    expect(escolhaDaLinha(linha({ status: 'ignorada' }), { x1: 'outro' })).toBeNull();
  });

  it('só dá para selecionar linha pendente que tenha um lançamento escolhido', () => {
    expect(podeSelecionar(linha(), {})).toBe(true);
    expect(podeSelecionar(linha({ sugestao: null }), {})).toBe(false);
    expect(podeSelecionar(linha({ sugestao: null }), { x1: 'l9' })).toBe(true);
    expect(podeSelecionar(linha({ status: 'criada' }), { x1: 'l9' })).toBe(false);
  });
});

describe('confirmar em lote', () => {
  it('monta um item por linha selecionada, na ordem da tela, com a escolha de cada uma', () => {
    const a = linha({ id: 'a' });
    const b = linha({ id: 'b', sugestao: null });
    const c = linha({ id: 'c', sugestao: { candidatos: [cand({ lancamentoId: 'lc' })], jaLancado: null, dica: null, textoDica: null, ambigua: false } });
    const d = linha({ id: 'd' });

    const pedido = montarPedidoDoLote([a, b, c, d], new Set(['c', 'a', 'b']), { b: 'lb' });

    expect(pedido.itens).toEqual([{ linhaId: 'a', lancamentoId: 'l1' }, { linhaId: 'b', lancamentoId: 'lb' }, { linhaId: 'c', lancamentoId: 'lc' }]);
    expect(pedido.semEscolha).toEqual([]);
  });

  it('linha selecionada sem lançamento escolhido fica de fora e é avisada', () => {
    const semNada = linha({ id: 's', sugestao: null });
    const pedido = montarPedidoDoLote([semNada, linha({ id: 'ok' })], new Set(['s', 'ok']), {});
    expect(pedido.itens).toEqual([{ linhaId: 'ok', lancamentoId: 'l1' }]);
    expect(pedido.semEscolha).toEqual(['s']);
  });

  it('linha que não é mais pendente nunca entra no pedido', () => {
    const pedido = montarPedidoDoLote([linha({ id: 'z', status: 'conciliada' })], new Set(['z']), { z: 'l1' });
    expect(pedido.itens).toEqual([]);
  });

  it('resume o resultado do lote em português', () => {
    expect(resumoDoLote({ conciliadas: 3, falhas: 0, resultados: [] })).toEqual({ tipo: 'sucesso', texto: '3 linhas confirmadas.' });
    expect(resumoDoLote({ conciliadas: 1, falhas: 0, resultados: [] })).toEqual({ tipo: 'sucesso', texto: '1 linha confirmada.' });
    expect(resumoDoLote({ conciliadas: 2, falhas: 1, resultados: [{ linhaId: 'a', ok: false, erro: 'Esta linha já foi tratada.' }] }))
      .toEqual({ tipo: 'aviso', texto: '2 linhas confirmadas. 1 não foi confirmada: Esta linha já foi tratada.' });
    expect(resumoDoLote({ conciliadas: 0, falhas: 2, resultados: [{ linhaId: 'a', ok: false, erro: 'Erro A' }, { linhaId: 'b', ok: false, erro: 'Erro B' }] }))
      .toEqual({ tipo: 'erro', texto: 'Nenhuma linha foi confirmada. 2 com problema: Erro A (e mais 1)' });
  });
});

describe('filtros da lista', () => {
  it('monta a query só com o que foi preenchido', () => {
    expect(montarQueryLinhas({ status: 'pendente', contaId: '', busca: '', de: '', ate: '', pagina: 1, tamanho: 20 })).toBe('status=pendente&pagina=1&tamanho=20');
    expect(montarQueryLinhas({ status: 'todas', contaId: 'c 1', busca: ' luz & água ', de: '2026-12-01', ate: '2026-12-31', pagina: 3, tamanho: 50 }))
      .toBe('status=todas&contaBancariaId=c%201&busca=luz%20%26%20%C3%A1gua&de=2026-12-01&ate=2026-12-31&pagina=3&tamanho=50');
  });

  it('as abas mostram a quantidade de cada situação', () => {
    expect(contagemDasAbas({ pendente: 4, conciliada: 2, criada: 0, ignorada: 1 })).toEqual([
      { chave: 'pendente', rotulo: 'Pendentes', qtd: 4 }, { chave: 'conciliada', rotulo: 'Conciliadas', qtd: 2 },
      { chave: 'criada', rotulo: 'Criadas', qtd: 0 }, { chave: 'ignorada', rotulo: 'Ignoradas', qtd: 1 },
    ]);
    expect(contagemDasAbas(undefined).map(a => a.qtd)).toEqual([0, 0, 0, 0]);
  });
});

describe('categorias do "Criar lançamento"', () => {
  const cats = [{ id: '1', nome: 'Aluguel', tipo: 'pagar', ativa: true }, { id: '2', nome: 'Vendas', tipo: 'receber', ativa: true }, { id: '3', nome: 'Outros', tipo: 'ambos', ativa: true }, { id: '4', nome: 'Velha', tipo: 'pagar', ativa: false }];
  it('saída usa despesa e "ambos"; entrada usa receita e "ambos"; inativas ficam de fora', () => {
    expect(categoriasParaLinha(cats, -10).map(c => c.id)).toEqual(['1', '3']);
    expect(categoriasParaLinha(cats, 10).map(c => c.id)).toEqual(['2', '3']);
  });
});

describe('período rápido (dia do relógio local, nunca UTC)', () => {
  // O vitest roda em America/Campo_Grande (UTC-4): 21h30 do dia 31/12 já é 01h30 do dia 01/01 em UTC
  const noite = new Date(2026, 11, 31, 21, 30);

  it('a noite não vira o dia seguinte', () => {
    expect(noite.toISOString().slice(0, 10)).toBe('2027-01-01');   // o erro que isto evita
    expect(periodoRapido('mes', noite)).toEqual({ de: '2026-12-01', ate: '2026-12-31' });
    expect(periodoRapido('30dias', noite)).toEqual({ de: '2026-12-02', ate: '2026-12-31' });
  });

  it('30 dias atravessam a virada de mês e de ano', () => {
    expect(periodoRapido('30dias', new Date(2026, 0, 10, 8, 0))).toEqual({ de: '2025-12-12', ate: '2026-01-10' });
  });

  it('"tudo" limpa as datas', () => {
    expect(periodoRapido('tudo')).toEqual({ de: '', ate: '' });
  });

  it('reconhece qual atalho está valendo', () => {
    expect(periodoAtual('', '', noite)).toBe('tudo');
    expect(periodoAtual('2026-12-01', '2026-12-31', noite)).toBe('mes');
    expect(periodoAtual('2026-12-02', '2026-12-31', noite)).toBe('30dias');
    expect(periodoAtual('2026-11-01', '2026-11-15', noite)).toBe('personalizado');
    expect(periodoAtual('2026-12-01', '', noite)).toBe('personalizado');
  });
});

const previsao = (o: Partial<PrevisaoFatura> = {}): PrevisaoFatura => ({
  cartaoId: 'c1', cartaoNome: 'Mercado Pago', taxaJurosMensal: 8, ano: 2026, mes: 12, vencimento: '2026-12-14T12:00:00Z', status: 'pendente',
  totalCompras: 488.23, antecipado: 0, parcelasDoMes: 0, devido: 488.23, valorDoExtrato: 187.47, formaSugerida: 'parcelado', meses: [], ...o,
});

describe('pagar fatura pelo extrato', () => {
  it('rótulos das decisões novas', () => {
    expect(rotuloDaDecisao('fatura')).toBe('Pagamento de fatura de cartão');
    expect(rotuloDaDecisao('transferiu')).toBe('Transferência entre contas registrada');
    expect(rotuloDaDecisao('ja_registrada')).toBe('Ligada a uma transferência que já estava registrada');
  });

  it('parcela do financiamento: mesma conta do servidor (juros simples, centavos)', () => {
    expect(parcelaDoFinanciamento(300.76, 0, 2)).toBe(150.38);
    expect(parcelaDoFinanciamento(100, 10, 2)).toBe(60);
    expect(parcelaDoFinanciamento(0, 10, 2)).toBe(0);
    expect(parcelaDoFinanciamento(100, 10, 0)).toBe(0);
  });

  it('restante a parcelar nunca fica negativo', () => {
    expect(restanteAParcelar(488.23, 187.47)).toBe(300.76);
    expect(restanteAParcelar(100, 150)).toBe(0);
  });

  it('total: aceita diferença pequena e recusa a grande', () => {
    expect(erroDoPagamentoDeFatura(previsao({ valorDoExtrato: 488.23 }), 'total', 2)).toBeNull();
    expect(erroDoPagamentoDeFatura(previsao({ valorDoExtrato: 487.5 }), 'total', 2)).toBeNull();
    expect(erroDoPagamentoDeFatura(previsao(), 'total', 2)).toContain('é diferente do total da fatura');
    expect(erroDoPagamentoDeFatura(previsao({ devido: 0 }), 'total', 2)).toBe('Esta fatura não tem nada a pagar.');
  });

  it('parcial só com valor menor que o devido', () => {
    expect(erroDoPagamentoDeFatura(previsao(), 'parcial', 2)).toBeNull();
    expect(erroDoPagamentoDeFatura(previsao({ valorDoExtrato: 488.23 }), 'parcial', 2)).toContain('menor que o total');
  });

  it('parcelado: entrada menor que o devido e de 2 a 24 parcelas', () => {
    expect(erroDoPagamentoDeFatura(previsao(), 'parcelado', 2)).toBeNull();
    expect(erroDoPagamentoDeFatura(previsao(), 'parcelado', 24)).toBeNull();
    expect(erroDoPagamentoDeFatura(previsao(), 'parcelado', 1)).toBe('Escolha entre 2 e 24 parcelas.');
    expect(erroDoPagamentoDeFatura(previsao(), 'parcelado', 25)).toBe('Escolha entre 2 e 24 parcelas.');
    expect(erroDoPagamentoDeFatura(previsao(), 'parcelado', 2.5)).toBe('Escolha entre 2 e 24 parcelas.');
    expect(erroDoPagamentoDeFatura(previsao({ valorDoExtrato: 488.23 }), 'parcelado', 2)).toContain('ele é a entrada');
  });

  it('antecipação não passa do total das compras', () => {
    expect(erroDoPagamentoDeFatura(previsao(), 'antecipado', 2)).toBeNull();
    expect(erroDoPagamentoDeFatura(previsao({ antecipado: 400 }), 'antecipado', 2)).toBe('O valor adiantado não pode ultrapassar o total da fatura.');
  });

  it('fatura já paga e sem previsão', () => {
    expect(erroDoPagamentoDeFatura(previsao({ status: 'pago' }), 'total', 2)).toBe('Esta fatura já está paga. Escolha outro mês.');
    expect(erroDoPagamentoDeFatura(null, 'total', 2)).toBe('Escolha o cartão e espere a fatura carregar.');
  });

  it('pedido: só o parcelado leva parcelas e a primeira parcela vazia vira nula', () => {
    const d = { cartaoId: 'c1', ano: 2026, mes: 12, modo: 'total' as const, totalParcelas: 2, primeiraParcela: '2027-01-14' };
    expect(pedidoDePagarFatura(d)).toEqual({ cartaoId: 'c1', ano: 2026, mes: 12, modo: 'total' });
    expect(pedidoDePagarFatura({ ...d, modo: 'parcelado' })).toEqual({ cartaoId: 'c1', ano: 2026, mes: 12, modo: 'parcelado', totalParcelas: 2, primeiraParcela: '2027-01-14' });
    expect(pedidoDePagarFatura({ ...d, modo: 'parcelado', primeiraParcela: '' })).toMatchObject({ primeiraParcela: null });
  });

  it('nome do mês, cartões ativos e texto do cartão sugerido', () => {
    expect(nomeDoMes(2026, 12)).toBe('dezembro de 2026');
    expect(nomeDoMes(2027, 1)).toBe('janeiro de 2027');
    expect(cartoesAtivos([{ id: 'a', nome: 'A' }, { id: 'b', nome: 'B', ativo: false }]).map(c => c.id)).toEqual(['a']);
    expect(textoDoCartaoSugerido('Mercado Pago')).toBe('Parece pagamento do cartão Mercado Pago.');
    expect(textoDoCartaoSugerido(null)).toBe('');
  });
});

describe('transferência pelo extrato', () => {
  const existente = { grupoId: 'g1', valor: 500, data: '2026-12-10T12:00:00Z', observacao: null };

  it('só manda o grupo quando o usuário escolheu ligar à transferência que já existe', () => {
    expect(pedidoDeTransferencia('c2', existente, true)).toEqual({ contaOutraId: 'c2', transferenciaGrupoId: 'g1' });
    expect(pedidoDeTransferencia('c2', existente, false)).toEqual({ contaOutraId: 'c2' });
    expect(pedidoDeTransferencia('c2', null, true)).toEqual({ contaOutraId: 'c2' });
  });

  it('outra conta: ativas e diferentes da conta do extrato', () => {
    const contas = [{ id: 'c1', ativa: true }, { id: 'c2', ativa: true }, { id: 'c3', ativa: false }, { id: 'c4' }];
    expect(contasParaTransferencia(contas, 'c1').map(c => c.id)).toEqual(['c2', 'c4']);
  });
});

describe('data do lançamento criado pelo extrato', () => {
  it('o dia da linha vem do texto, sem virar o dia pelo fuso', () => {
    expect(diaDaLinha({ data: '2026-12-14T12:00:00Z' })).toBe('2026-12-14');
    expect(diaDaLinha({ data: '2026-12-14T00:00:00Z' })).toBe('2026-12-14');
    expect(diaDaLinha({ data: 'x' })).toBe('');
  });

  it('valida data vazia, antiga demais e futura; hoje vale', () => {
    expect(erroDaDataDoLancamento('', '2026-12-14')).toBe('Informe a data.');
    expect(erroDaDataDoLancamento('1999-12-31', '2026-12-14')).toBe('A data precisa ser de 2000 em diante.');
    expect(erroDaDataDoLancamento('2026-12-15', '2026-12-14')).toBe('A data não pode ser no futuro.');
    expect(erroDaDataDoLancamento('2026-12-14', '2026-12-14')).toBeNull();
    expect(erroDaDataDoLancamento('2026-12-12', '2026-12-14')).toBeNull();
  });
});

import { acaoDaLinha, dataExtenso, montarPlano, planoPadraoDaLinha, resumoDasLinhas } from './conciliacao';
describe('visual do celular', () => {
  it('data por extenso, lida do texto', () => {
    expect(dataExtenso('2026-12-01T12:00:00Z')).toBe('1 dez');
    expect(dataExtenso('2026-01-15T00:00:00Z')).toBe('15 jan');
    expect(dataExtenso('')).toBe('');
    expect(dataExtenso('2026-13-01')).toBe('1');
  });
  it('ação da linha pelo status ou pelo que está escolhido', () => {
    expect(acaoDaLinha(linha(), 'm')).toBe('m');
    expect(acaoDaLinha(linha(), 'n')).toBe('n');
    expect(acaoDaLinha(linha(), 't:c2')).toBe('t');
    expect(acaoDaLinha(linha(), 'i')).toBe('i');
    expect(acaoDaLinha(linha(), 'qualquer')).toBe('n');
    expect(acaoDaLinha(linha({ status: 'ignorada' }), 'm')).toBe('i');
    expect(acaoDaLinha(linha({ status: 'conciliada' }), 'n')).toBe('m');
    expect(acaoDaLinha(linha({ status: 'criada' }), 'm')).toBe('n');
  });
  const comTransf = () => linha({ sugestao: { candidatos: [], jaLancado: null, dica: null, textoDica: null, ambigua: false, transferenciaExistente: { grupoId: 'g', valor: 1, data: '2026-12-03', observacao: null } } });
  it('plano padrão: conciliar, transferência (só com uma outra conta) ou criar', () => {
    expect(planoPadraoDaLinha(linha(), {}, [])).toBe('m');
    expect(planoPadraoDaLinha(linha({ sugestao: null }), { x1: 'l9' }, [])).toBe('m');
    expect(planoPadraoDaLinha(linha({ sugestao: null }), {}, ['c2'])).toBe('n');
    expect(planoPadraoDaLinha(comTransf(), {}, ['c2'])).toBe('t:c2');
    expect(planoPadraoDaLinha(comTransf(), {}, ['c2', 'c3'])).toBe('n');
    expect(planoPadraoDaLinha(comTransf(), {}, [])).toBe('n');
  });
  it('resumo: chips pelo que está escolhido e totais do extrato', () => {
    const linhas = [linha({ id: 'a', valor: -350 }), linha({ id: 'b', valor: 3500 }), linha({ id: 'c', valor: -23.5 }), linha({ id: 'd', valor: -10 }), linha({ id: 'e', valor: -5, status: 'conciliada' })];
    const plano = (l: { id: string }) => ({ a: 'm', b: 'n', c: 't:c2', d: 'i' }[l.id] ?? 'n');
    expect(resumoDasLinhas(linhas, plano, 2)).toEqual({ conciliar: 1, novos: 1, transferencias: 1, ignorar: 3, entradas: 3500, saidas: 388.5 });
  });
  it('plano a aplicar: separa conciliar, criar, transferir e ignorar e conta as despesas sem categoria', () => {
    const linhas = [linha({ id: 'a' }), linha({ id: 'b', valor: 50 }), linha({ id: 'c' }), linha({ id: 'd' }), linha({ id: 'e' }), linha({ id: 'f', status: 'ignorada' })];
    const planos: Record<string, string> = { a: 'm', b: 'n', c: 'n', d: 't:c2', e: 'i' };
    const r = montarPlano(linhas, l => planos[l.id] ?? 'n', { x1: 'l9' }, { c: 'cat-1' });
    expect(r.conciliar).toEqual([{ linhaId: 'a', lancamentoId: expect.any(String) }]);
    expect(r.criar.map(c => [c.linha.id, c.categoriaId])).toEqual([['b', null], ['c', 'cat-1']]);
    expect(r.transferir).toEqual([{ linha: expect.objectContaining({ id: 'd' }), contaOutraId: 'c2' }]);
    expect(r.ignorar.map(l => l.id)).toEqual(['e']);
    expect(r.semCategoria).toBe(0);
    const sem = montarPlano([linha({ id: 'z' })], () => 'n', {}, {});
    expect(sem.semCategoria).toBe(1);
  });
});
