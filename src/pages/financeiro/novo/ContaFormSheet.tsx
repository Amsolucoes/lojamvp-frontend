import { useState } from 'react';
import { api } from '../../../services/api';
import { useToast } from '../../../context/ToastContext';
import { CampoValorCalculadora } from '../../../components/CampoValorCalculadora';
import { InputMoeda } from '../../../components/InputMoeda';
import { BankBadge } from '../../../utils/bancos';
import { bancoForaDosPrincipais, bancosPrincipais, nomeCurtoDoBanco, outrosBancos } from '../../../utils/contaFormNovo';
import type { ContaNova } from '../../../utils/contasNovo';
import { erroDaConta, formContaVazio, formDaConta, montarConta, type FormConta } from '../../../utils/editarContaNovo';

interface Props { conta: ContaNova | null; onFechar: () => void; onSalva: () => void }

// Janela de cadastrar uma conta nova ou editar nome, banco, saldo inicial e cheque especial de uma existente.
export function ContaFormSheet({ conta, onFechar, onSalva }: Props) {
  const { sucesso, erro } = useToast();
  const [form, setForm] = useState<FormConta>(() => (conta ? formDaConta(conta) : formContaVazio()));
  const [salvando, setSalvando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const [maisBancos, setMaisBancos] = useState(() => bancoForaDosPrincipais(conta?.banco ?? ''));
  const [busca, setBusca] = useState('');

  function mudar<K extends keyof FormConta>(campo: K, valor: FormConta[K]) { setForm(f => ({ ...f, [campo]: valor })); setAviso(null); }

  async function salvar() {
    const msg = erroDaConta(form);
    if (msg) { setAviso(msg); return; }
    setSalvando(true);
    try {
      if (conta) await api.put(`/api/financeiro/contas/${conta.id}`, montarConta(form));
      else await api.post('/api/financeiro/contas', montarConta(form));
      sucesso(conta ? 'Conta atualizada.' : 'Conta criada!');
      onSalva();
    } catch (e) {
      erro((e as Error).message || 'Não foi possível salvar a conta.');
    } finally { setSalvando(false); }
  }

  const outros = outrosBancos(busca);
  const escolher = (id: string) => mudar('banco', id);
  const botaoBanco = (id: string, nome: string, rotulo: string, icone: React.ReactNode) => (
    <button key={id} type="button" className={`fn-banco${form.banco === id ? ' on' : ''}`} aria-label={nome} aria-pressed={form.banco === id} onClick={() => escolher(id)}>
      {icone}<span>{rotulo}</span>
    </button>
  );
  return (
    <div className="modal-overlay fn-sheet-calc" onClick={e => { if (e.target === e.currentTarget) onFechar(); }}>
      <div className="modal" role="dialog" aria-label={conta ? 'Editar conta' : 'Nova conta'} style={{ maxWidth: 440 }}>
        <div className="modal-body fn-form fn-form-p">
          <h2 className="fn-form-titulo">{conta ? 'Editar conta' : 'Nova conta'}</h2>
          <p className="fn-form-sub">Banco, carteira ou qualquer lugar onde o dinheiro fica.</p>
          <div className="fn-campo">
            <span className="fn-campo-rotulo" id="fn-cc-banco">Banco</span>
            <div className="fn-bancos" role="group" aria-labelledby="fn-cc-banco">
              {bancosPrincipais().map(b => botaoBanco(b.id, b.nome, nomeCurtoDoBanco(b.id, b.nome), <BankBadge bancoId={b.id} tamanho={34} />))}
              {botaoBanco('outro', 'Outro', 'Outro', <span className="fn-banco-outro" aria-hidden="true">+</span>)}
            </div>
            <button type="button" className="fn-editar-link fn-link-linha" aria-expanded={maisBancos} onClick={() => setMaisBancos(v => !v)}>
              {maisBancos ? 'Menos bancos ▴' : 'Mais bancos ▾'}
            </button>
            {maisBancos && (
              <>
                <input type="search" aria-label="Buscar banco" placeholder="Buscar banco…" value={busca} onChange={e => setBusca(e.target.value)} />
                <div className="fn-bancos">
                  {outros.map(b => botaoBanco(b.id, b.nome, nomeCurtoDoBanco(b.id, b.nome), <BankBadge bancoId={b.id} tamanho={34} />))}
                </div>
                {outros.length === 0 && <p className="fn-fatura-info">Nenhum banco encontrado.</p>}
              </>
            )}
          </div>
          <div className="fn-campo">
            <label className="fn-campo-rotulo" htmlFor="fn-cc-nome">Nome da conta</label>
            <input id="fn-cc-nome" value={form.nome} onChange={e => mudar('nome', e.target.value)} placeholder="Ex.: Nubank pessoal, Reserva" />
          </div>
          <div className="fn-dois">
            <div className="fn-campo">
              <label className="fn-campo-rotulo" htmlFor="fn-cc-saldo">Saldo inicial (R$)</label>
              <InputMoeda id="fn-cc-saldo" permitirNegativo value={form.saldoInicial} onChange={v => mudar('saldoInicial', v)} placeholder="0,00" />
            </div>
            <div className="fn-campo">
              <label className="fn-campo-rotulo" htmlFor="fn-cc-limite">Cheque especial</label>
              <CampoValorCalculadora id="fn-cc-limite" value={form.limite} onChange={v => mudar('limite', v)} />
            </div>
          </div>
          {conta && <p className="fn-fatura-info">Mudar o saldo inicial muda o saldo atual. Para corrigir o saldo de hoje, use "Ajustar saldo".</p>}
          {aviso && <p className="fn-aviso-erro" role="alert">{aviso}</p>}
          <div className="fn-acoes">
            <button type="button" className="btn-secondary" onClick={onFechar}>Cancelar</button>
            <button type="button" className="btn-primary" disabled={salvando} onClick={() => void salvar()}>{salvando ? 'Salvando…' : conta ? 'Salvar' : 'Criar conta'}</button>
          </div>
        </div>
      </div>
    </div>
  );
}
