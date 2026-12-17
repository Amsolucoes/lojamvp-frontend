import { Image as IconeImagem, X } from 'lucide-react';
import { useState } from 'react';

// Miniatura quadrada do produto (listas, busca e carrinho). Sem foto mostra um ícone neutro, para manter o alinhamento.
// Com `ampliavel`, clicar abre a foto maior.
export function MiniaturaProduto({ miniUrl, fotoUrl, nome, tamanho = 40, ampliavel = false }: {
  miniUrl?: string | null; fotoUrl?: string | null; nome: string; tamanho?: number; ampliavel?: boolean;
}) {
  const [aberta, setAberta] = useState(false);
  const [falhou, setFalhou] = useState(false);
  const caixa: React.CSSProperties = { width: tamanho, height: tamanho, flexShrink: 0, borderRadius: 6, overflow: 'hidden', background: 'var(--bg-3)', border: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-3)' };

  if (!miniUrl || falhou) {
    return <div className="foto-mini foto-mini-vazia" style={caixa} aria-hidden="true"><IconeImagem size={Math.round(tamanho * 0.45)} /></div>;
  }
  const imagem = <img src={miniUrl} alt={nome} loading="lazy" onError={() => setFalhou(true)} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />;

  if (!ampliavel) return <div className="foto-mini" style={caixa}>{imagem}</div>;
  return (
    <>
      <button type="button" className="foto-mini foto-mini-botao" style={{ ...caixa, padding: 0, cursor: 'zoom-in' }} title={`Ver foto de ${nome}`} aria-label={`Ver foto de ${nome}`} onClick={() => setAberta(true)}>
        {imagem}
      </button>
      {aberta && (
        <div className="modal-overlay" role="dialog" aria-label={`Foto de ${nome}`} onClick={() => setAberta(false)}>
          <div style={{ position: 'relative', maxWidth: '92vw', maxHeight: '88vh' }} onClick={e => e.stopPropagation()}>
            <img src={fotoUrl || miniUrl} alt={nome} style={{ maxWidth: '92vw', maxHeight: '84vh', borderRadius: 10, display: 'block', background: 'var(--bg-2)' }} />
            <button type="button" className="btn-secondary" aria-label="Fechar foto" style={{ position: 'absolute', top: 8, right: 8, padding: 6 }} onClick={() => setAberta(false)}><X size={16} /></button>
          </div>
        </div>
      )}
    </>
  );
}
