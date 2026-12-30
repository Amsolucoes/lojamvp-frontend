import {
  categoriasParaLinha, dataExtenso, ehEntrada, nomeDoMes, rotuloDaDecisao, textoDoCartaoSugerido, valorBr, valorComSinal,
  type AcaoDaLinha, type Candidato, type CategoriaSimples, type LinhaExtrato,
} from '../../utils/conciliacao';
import type { EscolhaMostrada } from './LinhaExtratoItem';

interface Props {
  linha: LinhaExtrato;
  plano: string;                    // "m", "n", "t:<conta>" ou "i"
  acao: AcaoDaLinha;
  escolha: EscolhaMostrada | null;  // o lançamento com que vai conciliar (se houver)
  alternativas: Candidato[];        // outros lançamentos parecidos
  outrasContas: { id: string; nome: string }[];
  categorias: CategoriaSimples[];
  categoriaId: string;
  ocupada: boolean;
  onPlano: (valor: string) => void;
  onCategoria: (id: string) => void;
  onDesfazer: () => void;
}

const dia = (iso: string) => dataExtenso(iso);

// Uma movimentação do extrato no celular (como no protótipo): data, descrição e valor, uma lista para escolher o que fazer
// ("Conciliar com…", "Criar lançamento novo", transferência, ignorar) e a categoria quando for criar. Nada é feito até o "Aplicar conciliação".
export function LinhaExtratoCompacta({ linha, plano, acao, escolha, alternativas, outrasContas, categorias, categoriaId, ocupada, onPlano, onCategoria, onDesfazer }: Readonly<Props>) {
  const pendente = linha.status === 'pendente';
  const sug = linha.sugestao;
  const entrada = ehEntrada(linha.valor);

  return (
    <div className="card conc-linha conc-cc" data-testid={`linha-${linha.id}`} data-ac={acao}>
      <div className="conc-cc-topo">
        <span className="conc-cc-data">{dia(linha.data)}</span>
        <span className="conc-cc-desc" title={linha.descricao}>{linha.descricao || '(sem descrição)'}</span>
        <b className={`conc-cc-valor ${entrada ? 'entrada' : 'saida'}`}>{valorComSinal(linha.valor)}</b>
      </div>

      {pendente ? (
        <>
          {sug?.cartaoSugeridoNome && !entrada && <p className="conc-cc-dica">💳 {textoDoCartaoSugerido(sug.cartaoSugeridoNome)}</p>}
          {sug?.transferenciaExistente && (
            <p className="conc-cc-dica">Parece uma transferência: já existe {valorBr(sug.transferenciaExistente.valor)} em {dataExtenso(sug.transferenciaExistente.data)}.</p>
          )}
          {sug?.dica && <p className="conc-cc-dica">⚠️ {sug.textoDica}.</p>}
          {sug?.jaLancado && <p className="conc-cc-dica">Já lançado? {sug.jaLancado.descricao} — {valorBr(sug.jaLancado.valor)} ({sug.jaLancado.motivo}).</p>}
          {escolha?.valorDiferente && <p className="conc-cc-dica">O valor do lançamento é um pouco diferente do extrato; ele continua com o valor dele.</p>}

          <select className="conc-cc-select" aria-label={`O que fazer com ${linha.descricao}`} value={plano} disabled={ocupada} onChange={e => onPlano(e.target.value)}>
            {escolha && <option value="m">✓ Conciliar com: {escolha.descricao} · {dia(escolha.vencimento)} · previsto</option>}
            {alternativas.map(c => <option key={c.lancamentoId} value={`m:${c.lancamentoId}`}>✓ Conciliar com: {c.descricao} · {dia(c.vencimento)} · previsto</option>)}
            <option value="n">＋ Criar lançamento novo</option>
            {outrasContas.map(c => <option key={c.id} value={`t:${c.id}`}>⇄ {entrada ? 'Transferência recebida de ' : 'Transferência enviada para '}{c.nome}</option>)}
            <option value="i">⊘ Ignorar esta linha</option>
            <option value="x:outra">🔍 Escolher outro lançamento…</option>
            {!entrada && <option value="x:fatura">💳 Pagar fatura do cartão…</option>}
            <option value="x:ja">🔗 Já estava lançado…</option>
          </select>
          {acao === 'n' && (
            <select className="conc-cc-select" aria-label="Categoria" value={categoriaId} disabled={ocupada} onChange={e => onCategoria(e.target.value)}>
              <option value="">{entrada ? 'Sem categoria' : 'Escolha a categoria…'}</option>
              {categoriasParaLinha(categorias, linha.valor).map(c => <option key={c.id} value={c.id}>{c.icone ? `${c.icone} ` : ''}{c.nome}</option>)}
            </select>
          )}
        </>
      ) : (
        <div className="conc-cc-decidida">
          <span>
            {rotuloDaDecisao(linha.decisao)}
            {linha.lancamento && <> — <strong>{linha.lancamento.descricao}</strong> ({valorBr(linha.lancamento.valor)}{linha.lancamento.contaNome ? `, ${linha.lancamento.contaNome}` : ''})</>}
            {linha.fatura && <> — <strong>{linha.fatura.cartaoNome}</strong>, fatura de {nomeDoMes(linha.fatura.ano, linha.fatura.mes)}{linha.fatura.antecipado ? ' (antecipação)' : ''}</>}
            {linha.transferencia && <> — {linha.transferencia.outraContaNome ? <>com <strong>{linha.transferencia.outraContaNome}</strong>, </> : null}{valorBr(linha.transferencia.valor)}</>}
            {!linha.lancamento && linha.lancamentoId && <> — o lançamento ligado foi excluído</>}
            {linha.decididoPorNome && <span className="conc-quem"> · por {linha.decididoPorNome}</span>}
          </span>
          <button type="button" className="btn-secondary" disabled={ocupada} onClick={onDesfazer}>Desfazer</button>
        </div>
      )}
    </div>
  );
}
