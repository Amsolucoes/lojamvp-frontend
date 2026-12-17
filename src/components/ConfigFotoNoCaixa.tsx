import { useState } from 'react';
import { useApp } from '../context/AppContext';
import { useToast } from '../context/ToastContext';
import { api } from '../services/api';

// Opção da loja: mostrar (ou não) a foto do produto na busca e no carrinho do caixa.
export function ConfigFotoNoCaixa() {
  const { exibirFotoNoCaixa, setExibirFotoNoCaixa } = useApp();
  const { sucesso, erro } = useToast();
  const [salvando, setSalvando] = useState(false);

  async function alterar(exibir: boolean) {
    setSalvando(true);
    try {
      const res = await api.patch<{ exibirFotoNoCaixa: boolean }>('/api/loja/exibir-foto-caixa', { exibir });
      setExibirFotoNoCaixa(res.exibirFotoNoCaixa);
      sucesso(res.exibirFotoNoCaixa ? 'A foto dos produtos aparece no caixa.' : 'A foto dos produtos não aparece mais no caixa.');
    } catch (e) {
      erro((e as Error).message);
    } finally { setSalvando(false); }
  }

  return (
    <div className="card">
      <div style={{ fontSize: 15, fontWeight: 600 }}>Fotos dos produtos</div>
      <p style={{ fontSize: 12, color: 'var(--text-3)', marginTop: 4, marginBottom: 16 }}>
        A foto é cadastrada em Produtos. Aqui você escolhe se ela também aparece na busca e no carrinho do caixa
        (desligue se o computador do caixa for lento ou a internet fraca).
      </p>
      <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, cursor: salvando ? 'wait' : 'pointer' }}>
        <input type="checkbox" checked={exibirFotoNoCaixa} disabled={salvando}
          style={{ width: 16, height: 16, margin: 0, flexShrink: 0 }}
          onChange={e => alterar(e.target.checked)} />
        <span>Mostrar a foto do produto no caixa</span>
      </label>
    </div>
  );
}
