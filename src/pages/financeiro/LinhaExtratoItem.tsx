import { dataBr, dataExtenso, ehEntrada, nomeDoMes, rotuloDaDecisao, textoDaSugestao, textoDoCartaoSugerido, valorBr, valorComSinal, type AcaoDaLinha, type Candidato, type LinhaExtrato } from '../../utils/conciliacao';

export interface EscolhaMostrada { lancamentoId: string; descricao: string; valor: number; vencimento: string; motivo?: string; valorDiferente?: boolean; doUsuario: boolean }

interface Props {
  linha: LinhaExtrato;
  escolha: EscolhaMostrada | null;
  selecionada: boolean;
  ocupada: boolean;
  onSelecionar: (marcada: boolean) => void;
  onConfirmar: () => void;
  onUsarCandidato: (c: Candidato) => void;
  onOutra: () => void;
  onCriar: () => void;
  onFatura: () => void;
  onTransferencia: () => void;
  onJaLancado: () => void;
  onIgnorar: () => void;
  onDesfazer: () => void;
  compacto?: boolean;      // celular (novo financeiro): data por extenso, barra colorida à esquerda e sugestão em caixinha
  acao?: AcaoDaLinha;
}

const ROTULO_SITUACAO = { pendente: 'Pendente', conciliada: 'Conciliada', criada: 'Criada', ignorada: 'Ignorada' } as const;
const COR_SITUACAO = { pendente: 'badge-yellow', conciliada: 'badge-green', criada: 'badge-blue', ignorada: 'badge-accent' } as const;

// Uma movimentação do extrato: no computador vira uma linha larga; no celular, um card.
// Para as pendentes mostra a sugestão e os botões; para as decididas, o que foi feito e o botão Desfazer. Nada é confirmado sem clique.
export function LinhaExtratoItem({ linha, escolha, selecionada, ocupada, onSelecionar, onConfirmar, onUsarCandidato, onOutra, onCriar, onFatura, onTransferencia, onJaLancado, onIgnorar, onDesfazer, compacto = false, acao }: Readonly<Props>) {
  const pendente = linha.status === 'pendente';
  const sug = linha.sugestao;
  const alternativas = (sug?.candidatos ?? []).filter(c => c.lancamentoId !== escolha?.lancamentoId);

  return (
    <div className={`card conc-linha conc-${linha.status}${compacto ? ' conc-cc' : ''}`} data-testid={`linha-${linha.id}`} data-ac={compacto ? acao : undefined}>
      <div className="conc-linha-topo">
        {pendente && (
          <input type="checkbox" className="conc-check" checked={selecionada} disabled={!escolha || ocupada}
            aria-label={`Selecionar ${linha.descricao}`} title={escolha ? 'Selecionar para confirmar em lote' : 'Escolha primeiro com qual conta ela combina'}
            onChange={e => onSelecionar(e.target.checked)} />
        )}
        <div className="conc-data">{compacto ? dataExtenso(linha.data) : dataBr(linha.data)}</div>
        <div className="conc-desc" title={linha.descricao}>{linha.descricao || '(sem descrição)'}</div>
        <div className={`conc-valor ${ehEntrada(linha.valor) ? 'entrada' : 'saida'}`}>{valorComSinal(linha.valor)}</div>
        {!(compacto && pendente) && <span className={`badge ${COR_SITUACAO[linha.status]} conc-status`}>{ROTULO_SITUACAO[linha.status]}</span>}
      </div>

      {pendente ? (
        <div className="conc-corpo">
          {sug?.cartaoSugeridoNome && !ehEntrada(linha.valor) && (
            <div className="conc-dica conc-cartao">💳 {textoDoCartaoSugerido(sug.cartaoSugeridoNome)} Use “Pagar fatura do cartão” para vincular à fatura.</div>
          )}
          {sug?.transferenciaExistente && (
            <div className="conc-ja">Já existe uma transferência de {valorBr(sug.transferenciaExistente.valor)} em {dataBr(sug.transferenciaExistente.data)}: use “Transferência entre contas” para ligar a ela.</div>
          )}
          {sug?.dica && <div className="conc-dica">⚠️ {sug.textoDica}. Em geral não é para casar com uma conta: crie o lançamento, pague a fatura, registre a transferência ou ignore.</div>}

          {escolha ? (
            <div className="conc-sugestao">
              <div>
                {compacto
                  ? <>✓ Conciliar com: <strong>{escolha.descricao}</strong> · {dataExtenso(escolha.vencimento)} · previsto{escolha.doUsuario ? ' (escolha sua)' : ''}</>
                  : escolha.doUsuario
                    ? <>Você escolheu: <strong>{escolha.descricao}</strong> — {valorBr(escolha.valor)} — vence {dataBr(escolha.vencimento).slice(0, 5)}</>
                    : textoDaSugestao({ ...escolha, pontos: 0, motivo: escolha.motivo ?? '', valorDiferente: !!escolha.valorDiferente })}
              </div>
              {escolha.motivo && !escolha.doUsuario && <div className="conc-motivo">{escolha.motivo}</div>}
              {escolha.valorDiferente && <div className="conc-aviso">O valor do lançamento é um pouco diferente do extrato. O lançamento continua com o valor dele.</div>}
            </div>
          ) : (
            !sug?.dica && <div className="conc-sem-sugestao">{alternativas.length > 0 ? 'Confira as contas parecidas abaixo e escolha uma.' : 'Nenhuma conta parecida encontrada.'}</div>
          )}

          {sug?.ambigua && <div className="conc-aviso">Há mais de uma conta igualmente parecida. Confira antes de confirmar.</div>}

          {alternativas.length > 0 && (
            <ul className="conc-alternativas">
              {alternativas.map(c => (
                <li key={c.lancamentoId}>
                  <span>{c.descricao} — {valorBr(c.valor)} — vence {dataBr(c.vencimento).slice(0, 5)}{c.valorDiferente ? ' (valor diferente)' : ''}</span>
                  <button className="btn-ghost" disabled={ocupada} onClick={() => onUsarCandidato(c)}>Usar esta</button>
                </li>
              ))}
            </ul>
          )}

          {sug?.jaLancado && <div className="conc-ja">Já lançado? {sug.jaLancado.descricao} — {valorBr(sug.jaLancado.valor)} ({sug.jaLancado.motivo}).</div>}

          <div className="conc-acoes">
            <button className="btn-primary" disabled={!escolha || ocupada} onClick={onConfirmar} title={escolha ? undefined : 'Escolha com qual conta ela combina'}>Confirmar</button>
            <button className="btn-secondary" disabled={ocupada} onClick={onOutra}>Outra conta…</button>
            <button className="btn-secondary" disabled={ocupada || linha.valor === 0} onClick={onCriar}>Criar lançamento</button>
            {!ehEntrada(linha.valor) && linha.valor !== 0 && (
              <button className={sug?.cartaoSugeridoId ? 'btn-primary' : 'btn-secondary'} disabled={ocupada} onClick={onFatura}>Pagar fatura do cartão</button>
            )}
            <button className={sug?.transferenciaExistente ? 'btn-primary' : 'btn-secondary'} disabled={ocupada || linha.valor === 0} onClick={onTransferencia}>Transferência entre contas</button>
            <button className="btn-secondary" disabled={ocupada} onClick={onJaLancado}>Já lançado</button>
            <button className="btn-ghost" disabled={ocupada} onClick={onIgnorar}>Ignorar</button>
          </div>
        </div>
      ) : (
        <div className="conc-corpo conc-decidida">
          <div>
            {rotuloDaDecisao(linha.decisao)}
            {linha.lancamento && <> — <strong>{linha.lancamento.descricao}</strong> ({valorBr(linha.lancamento.valor)}{linha.lancamento.contaNome ? `, ${linha.lancamento.contaNome}` : ''})</>}
            {linha.fatura && <> — <strong>{linha.fatura.cartaoNome}</strong>, fatura de {nomeDoMes(linha.fatura.ano, linha.fatura.mes)}{linha.fatura.antecipado ? ' (antecipação)' : ''}</>}
            {linha.transferencia && <> — {linha.transferencia.outraContaNome ? <>com <strong>{linha.transferencia.outraContaNome}</strong>, </> : null}{valorBr(linha.transferencia.valor)}</>}
            {!linha.lancamento && linha.lancamentoId && <> — o lançamento ligado foi excluído</>}
            {linha.decididoPorNome && <span className="conc-quem"> · por {linha.decididoPorNome}</span>}
          </div>
          <button className="btn-secondary" disabled={ocupada} onClick={onDesfazer}>Desfazer</button>
        </div>
      )}
    </div>
  );
}
