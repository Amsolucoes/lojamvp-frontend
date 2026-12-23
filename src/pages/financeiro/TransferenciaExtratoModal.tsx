import { useState } from 'react';
import { X } from 'lucide-react';
import { contasParaTransferencia, dataBr, ehEntrada, pedidoDeTransferencia, valorBr, type LinhaExtrato } from '../../utils/conciliacao';

interface Props {
  linha: LinhaExtrato;
  contas: { id: string; nome: string; ativa?: boolean }[];
  contaNome: string;
  salvando: boolean;
  onConfirmar: (pedido: ReturnType<typeof pedidoDeTransferencia>) => void;
  onFechar: () => void;
}

// Informa que o valor foi uma transferência entre duas contas suas (ex.: Santander → Caixa). Registra a saída e a entrada;
// se a transferência já foi registrada (pelo extrato da outra conta), basta ligar a linha a ela, sem mexer nos saldos.
export function TransferenciaExtratoModal({ linha, contas, contaNome, salvando, onConfirmar, onFechar }: Readonly<Props>) {
  const opcoes = contasParaTransferencia(contas, linha.contaBancariaId);
  const existente = linha.sugestao?.transferenciaExistente ?? null;
  const [outraId, setOutraId] = useState('');
  const [usarExistente, setUsarExistente] = useState(!!existente);
  const entrada = ehEntrada(linha.valor);
  const valor = valorBr(Math.abs(linha.valor));

  return (
    <div className="modal-overlay" onClick={e => e.target === e.currentTarget && !salvando && onFechar()}>
      <div className="modal" style={{ maxWidth: 440 }} role="dialog" aria-label="Transferência entre contas pelo extrato">
        <div className="modal-header">
          <h2 style={{ fontSize: 16, fontWeight: 600 }}>Transferência entre contas</h2>
          <button className="btn-ghost" onClick={onFechar} aria-label="Fechar"><X size={16} /></button>
        </div>
        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <p style={{ fontSize: 13, color: 'var(--text-2)', lineHeight: 1.5 }}>
            {entrada ? 'Entrada' : 'Saída'} de <strong>{valor}</strong> em {dataBr(linha.data)}, na conta <strong>{contaNome}</strong>.
          </p>
          <div className="form-group">
            <label className="form-label" htmlFor="tr-outra">{entrada ? 'O dinheiro veio de qual conta?' : 'O dinheiro foi para qual conta?'}</label>
            <select id="tr-outra" value={outraId} onChange={e => setOutraId(e.target.value)}>
              <option value="">Escolha a conta…</option>
              {opcoes.map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </select>
            {opcoes.length === 0 && <span className="conc-aviso">Você precisa de outra conta cadastrada para registrar a transferência.</span>}
          </div>
          {existente && (
            <label className="conc-modo conc-aviso-neutro">
              <input type="checkbox" checked={usarExistente} onChange={e => setUsarExistente(e.target.checked)} />
              <span>Já existe uma transferência de {valorBr(existente.valor)} em {dataBr(existente.data)}{existente.observacao ? ` (${existente.observacao})` : ''}. Ligar a ela, sem lançar de novo e sem mexer nos saldos.</span>
            </label>
          )}
          <p style={{ fontSize: 12.5, color: 'var(--text-3)', lineHeight: 1.5 }}>
            {existente && usarExistente
              ? 'Os saldos continuam como estão: só esta linha do extrato fica ligada à transferência.'
              : 'Vai registrar a saída e a entrada nas duas contas, no dia da linha do extrato.'}
          </p>
        </div>
        <div className="modal-footer">
          <button className="btn-secondary" onClick={onFechar} disabled={salvando}>Cancelar</button>
          <button className="btn-primary" disabled={salvando || !outraId} onClick={() => onConfirmar(pedidoDeTransferencia(outraId, existente, usarExistente))}>
            {salvando ? 'Salvando…' : existente && usarExistente ? 'Ligar à transferência' : 'Registrar transferência'}
          </button>
        </div>
      </div>
    </div>
  );
}
