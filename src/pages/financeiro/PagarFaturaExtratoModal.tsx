import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { api } from '../../services/api';
import {
  ROTULO_MODO_FATURA, cartoesAtivos, dataBr, erroDoPagamentoDeFatura, nomeDoMes, parcelaDoFinanciamento, pedidoDePagarFatura, restanteAParcelar, valorBr,
  type CartaoSimples, type LinhaExtrato, type ModoFatura, type PrevisaoFatura,
} from '../../utils/conciliacao';

interface Props {
  linha: LinhaExtrato;
  cartoes: CartaoSimples[];
  cartaoInicialId: string | null;
  contaNome: string;
  salvando: boolean;
  onConfirmar: (pedido: ReturnType<typeof pedidoDePagarFatura>) => void;
  onFechar: () => void;
}

const MODOS: ModoFatura[] = ['total', 'parcelado', 'parcial', 'antecipado'];

// Liga uma saída do extrato à fatura de um cartão: o usuário escolhe o cartão, o mês e se pagou tudo, parcelou o resto, pagou uma parte ou antecipou.
// Quem faz as contas e as regras é o servidor; aqui só se mostra a prévia (o que falta pagar) e se evita enviar o que ele recusaria.
export function PagarFaturaExtratoModal({ linha, cartoes, cartaoInicialId, contaNome, salvando, onConfirmar, onFechar }: Readonly<Props>) {
  const lista = cartoesAtivos(cartoes);
  const [cartaoId, setCartaoId] = useState(cartaoInicialId ?? (lista.length === 1 ? lista[0].id : ''));
  const [mesEscolhido, setMesEscolhido] = useState<{ ano: number; mes: number } | null>(null);
  const [previsao, setPrevisao] = useState<PrevisaoFatura | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [erroPrevisao, setErroPrevisao] = useState<string | null>(null);
  const [modo, setModo] = useState<ModoFatura>('total');
  const [parcelas, setParcelas] = useState(2);
  const [primeira, setPrimeira] = useState('');

  useEffect(() => {
    if (!cartaoId) { setPrevisao(null); return; }
    let atual = true;
    setCarregando(true);
    const mes = mesEscolhido ? `&ano=${mesEscolhido.ano}&mes=${mesEscolhido.mes}` : '';
    api.get<PrevisaoFatura>(`/api/financeiro/extrato/linhas/${linha.id}/fatura?cartaoId=${encodeURIComponent(cartaoId)}${mes}`)
      .then(r => { if (!atual) return; setPrevisao(r); setErroPrevisao(null); if (!mesEscolhido) setModo(r.formaSugerida); })
      .catch(e => { if (atual) { setPrevisao(null); setErroPrevisao((e as Error).message); } })
      .finally(() => { if (atual) setCarregando(false); });
    return () => { atual = false; };
  }, [cartaoId, mesEscolhido, linha.id]);

  const valor = Math.abs(linha.valor);
  const erro = erroDoPagamentoDeFatura(previsao, modo, parcelas);
  const restante = previsao ? restanteAParcelar(previsao.devido, valor) : 0;
  const parcela = previsao ? parcelaDoFinanciamento(restante, previsao.taxaJurosMensal, parcelas) : 0;

  function trocarCartao(id: string) {
    setCartaoId(id);
    setMesEscolhido(null);
    setPrevisao(null);
  }

  return (
    <div className="modal-overlay" onClick={e => e.target === e.currentTarget && !salvando && onFechar()}>
      <div className="modal" style={{ maxWidth: 480 }} role="dialog" aria-label="Pagar fatura de cartão pelo extrato">
        <div className="modal-header">
          <h2 style={{ fontSize: 16, fontWeight: 600 }}>Pagar fatura do cartão</h2>
          <button className="btn-ghost" onClick={onFechar} aria-label="Fechar"><X size={16} /></button>
        </div>
        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <p style={{ fontSize: 13, color: 'var(--text-2)', lineHeight: 1.5 }}>
            Saída de <strong>{valorBr(valor)}</strong> em {dataBr(linha.data)}, da conta <strong>{contaNome}</strong>. O valor entra como pagamento da fatura (nada é lançado duas vezes).
          </p>

          <div className="form-group">
            <label className="form-label" htmlFor="fat-cartao">Cartão</label>
            <select id="fat-cartao" value={cartaoId} onChange={e => trocarCartao(e.target.value)}>
              <option value="">Escolha o cartão…</option>
              {lista.map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </select>
            {lista.length === 0 && <span className="conc-aviso">Nenhum cartão cadastrado. Cadastre o cartão em Financeiro → Cartões.</span>}
          </div>

          {erroPrevisao && <div className="conc-aviso" role="alert">{erroPrevisao}</div>}

          {previsao && (
            <>
              <div className="form-group">
                <label className="form-label" htmlFor="fat-mes">Fatura de</label>
                <select id="fat-mes" value={`${previsao.ano}-${previsao.mes}`}
                  onChange={e => { const [a, m] = e.target.value.split('-').map(Number); setMesEscolhido({ ano: a, mes: m }); }}>
                  {previsao.meses.map(m => (
                    <option key={`${m.ano}-${m.mes}`} value={`${m.ano}-${m.mes}`}>{nomeDoMes(m.ano, m.mes)} — vence {dataBr(m.vencimento).slice(0, 5)}{m.status === 'pago' ? ' (paga)' : ''}</option>
                  ))}
                </select>
              </div>

              <div className="conc-fatura-resumo" aria-live="polite">
                <div>Compras da fatura: <strong>{valorBr(previsao.totalCompras)}</strong></div>
                {previsao.antecipado > 0 && <div>Já adiantado: {valorBr(previsao.antecipado)}</div>}
                {previsao.parcelasDoMes > 0 && <div>Parcelas de financiamento no mês: {valorBr(previsao.parcelasDoMes)}</div>}
                <div>Falta pagar: <strong>{valorBr(previsao.devido)}</strong></div>
              </div>

              <fieldset className="conc-modos">
                <legend className="form-label">Como foi pago?</legend>
                {MODOS.map(m => (
                  <label key={m} className="conc-modo">
                    <input type="radio" name="modo-fatura" checked={modo === m} onChange={() => setModo(m)} /> {ROTULO_MODO_FATURA[m]}
                  </label>
                ))}
              </fieldset>

              {modo === 'parcelado' && (
                <div className="conc-parcelado">
                  <div className="conc-linha-campos">
                    <div className="form-group">
                      <label className="form-label" htmlFor="fat-parcelas">Parcelas do resto</label>
                      <input id="fat-parcelas" type="number" inputMode="numeric" min={2} max={24} value={parcelas}
                        onChange={e => setParcelas(Number(e.target.value))} />
                    </div>
                    <div className="form-group">
                      <label className="form-label" htmlFor="fat-primeira">1ª parcela (opcional)</label>
                      <input id="fat-primeira" type="date" value={primeira} onChange={e => setPrimeira(e.target.value)} />
                    </div>
                  </div>
                  <div className="conc-aviso-neutro">
                    O valor do extrato ({valorBr(valor)}) é a <strong>entrada</strong>. Sobram <strong>{valorBr(restante)}</strong> para parcelar
                    {erro ? '.' : <> em {parcelas}× de cerca de <strong>{valorBr(parcela)}</strong></>}
                    {previsao.taxaJurosMensal > 0 ? ` (juros de ${previsao.taxaJurosMensal}% ao mês cadastrados no cartão)` : ' (sem juros: o cartão não tem taxa cadastrada)'}.
                    O banco pode cobrar um valor diferente: confira e ajuste a taxa do cartão se precisar.
                  </div>
                </div>
              )}
            </>
          )}

          {previsao && erro && <div className="conc-aviso" role="alert">{erro}</div>}
        </div>
        <div className="modal-footer">
          <button className="btn-secondary" onClick={onFechar} disabled={salvando}>Cancelar</button>
          <button className="btn-primary" disabled={salvando || carregando || !!erro || !previsao}
            onClick={() => previsao && onConfirmar(pedidoDePagarFatura({ cartaoId, ano: previsao.ano, mes: previsao.mes, modo, totalParcelas: parcelas, primeiraParcela: primeira }))}>
            {salvando ? 'Salvando…' : 'Pagar fatura'}
          </button>
        </div>
      </div>
    </div>
  );
}
