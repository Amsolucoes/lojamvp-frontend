import { useRef, useState, type DragEvent } from 'react';
import { FileUp } from 'lucide-react';
import { api } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { ACEITA_EXTRATO, erroDoArquivoExtrato, resumoDaImportacao, type ResultadoImportacao } from '../../utils/conciliacao';

export interface ContaDoExtrato { id: string; nome: string; ativa: boolean }

interface Props {
  contas: ContaDoExtrato[];
  onImportado: (resultado: ResultadoImportacao, contaId: string) => void;
}

// Passo 1 da conciliação: escolher a conta, anexar o arquivo do extrato (OFX, CSV ou Excel), clicando ou arrastando, e importar.
// Importar só grava as linhas do extrato como "pendentes": nada no Financeiro muda até o usuário confirmar cada uma.
export function ImportadorExtrato({ contas, onImportado }: Readonly<Props>) {
  const { sucesso, erro } = useToast();
  const ativas = contas.filter(c => c.ativa);
  const [contaId, setContaId] = useState('');
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [arrastando, setArrastando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [resultado, setResultado] = useState<ResultadoImportacao | null>(null);
  const [erroLocal, setErroLocal] = useState<string | null>(null);
  const campoArquivo = useRef<HTMLInputElement>(null);

  const contaEscolhida = contaId || ativas[0]?.id || '';
  const resumo = resultado ? resumoDaImportacao(resultado) : null;

  function escolher(f: File | null) {
    setArquivo(f);
    setResultado(null);
    setErroLocal(f ? erroDoArquivoExtrato(f.name, f.size) : null);
  }

  function soltar(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setArrastando(false);
    escolher(e.dataTransfer.files?.[0] ?? null);
  }

  async function importar() {
    if (enviando) return;
    const problema = erroDoArquivoExtrato(arquivo?.name, arquivo?.size ?? 0) ?? (contaEscolhida ? null : 'Escolha a conta bancária do extrato.');
    if (problema || !arquivo) { setErroLocal(problema); if (problema) erro(problema); return; }
    setEnviando(true);
    try {
      const form = new FormData();
      form.append('contaBancariaId', contaEscolhida);
      form.append('arquivo', arquivo, arquivo.name);
      const r = await api.upload<ResultadoImportacao>('/api/financeiro/extrato/importar', form);
      setResultado(r);
      setErroLocal(null);
      setArquivo(null);
      if (campoArquivo.current) campoArquivo.current.value = '';
      sucesso(r.qtdNovas > 0 ? 'Extrato importado! Agora confira as sugestões abaixo.' : 'Extrato lido: não havia nada de novo.');
      onImportado(r, contaEscolhida);
    } catch (e) {
      const msg = (e as Error).message;
      setErroLocal(msg);
      erro(msg);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="card conc-importar">
      <div className="conc-importar-titulo">1. Importar o extrato do banco (OFX, CSV ou Excel)</div>

      <div className="conc-importar-grade">
        <div className="form-group">
          <label className="form-label" htmlFor="conc-conta">Conta bancária</label>
          <select id="conc-conta" value={contaEscolhida} onChange={e => setContaId(e.target.value)} disabled={enviando}>
            {ativas.length === 0 && <option value="">Cadastre uma conta primeiro</option>}
            {ativas.map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}
          </select>
        </div>

        <div
          className={`conc-solta${arrastando ? ' arrastando' : ''}`}
          onDragOver={e => { e.preventDefault(); setArrastando(true); }}
          onDragLeave={() => setArrastando(false)}
          onDrop={soltar}
          data-testid="area-solta"
        >
          <FileUp size={18} />
          <div className="conc-solta-texto">
            {arquivo ? <strong>{arquivo.name}</strong> : <span>Arraste o arquivo (.ofx, .csv ou .xlsx) aqui ou</span>}
          </div>
          <label className="btn-secondary conc-escolher">
            {arquivo ? 'Trocar arquivo' : 'Escolher arquivo'}
            <input ref={campoArquivo} type="file" accept={ACEITA_EXTRATO} aria-label="Arquivo do extrato" hidden onChange={e => escolher(e.target.files?.[0] ?? null)} />
          </label>
        </div>

        <button className="btn-primary conc-botao-importar" onClick={importar} disabled={enviando || !arquivo || ativas.length === 0}>
          {enviando ? 'Importando…' : 'Importar'}
        </button>
      </div>

      {erroLocal && <div className="conc-erro" role="alert">{erroLocal}</div>}

      {resumo && (
        <div className="conc-resultado" role="status">
          <div>{resumo.texto}</div>
          {resumo.aviso && <div className="conc-aviso">{resumo.aviso}</div>}
        </div>
      )}

      <details className="conc-ajuda">
        <summary>Como baixar o extrato do banco</summary>
        <ol>
          <li><strong>App do Santander (celular):</strong> em <em>Exportar extrato</em>, escolha o período e o formato <strong>CSV</strong> ou <strong>Excel</strong> (PDF não dá para importar). Depois compartilhe/salve o arquivo e anexe aqui.</li>
          <li><strong>Site do banco (computador):</strong> <em>Conta Corrente → Extrato</em>, escolha o período e use <em>exportar/baixar</em>. Se aparecer <strong>OFX</strong> (às vezes "Money"), também serve.</li>
          <li>Itaú, Nubank, Bradesco, Caixa e outros também têm "Exportar extrato". No seu banco o nome do menu pode variar.</li>
          <li>Não precisa se preocupar em baixar o mesmo período de novo: o que já foi importado é ignorado. Importar o mesmo período em CSV e depois em Excel também não duplica.</li>
        </ol>
        <p>Importar não muda nada no Financeiro. Você confirma cada linha (ou várias de uma vez) depois.</p>
      </details>
    </div>
  );
}
