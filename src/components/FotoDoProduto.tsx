import { Camera, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { AlteracaoFoto, LADO_MEDIA, LADO_MINIATURA, reduzirImagem, validarArquivoDeFoto } from '../utils/fotoProduto';
import { MiniaturaProduto } from './MiniaturaProduto';

// Campo de foto no cadastro do produto: escolhe (câmera/galeria), vê a prévia, troca ou remove.
// A foto só vai para a API quando o produto é salvo (quem salva usa `enviarAlteracaoDaFoto`).
export function FotoDoProduto({ nome, fotoAtualUrl, alteracao, aoAlterar }: {
  nome: string; fotoAtualUrl?: string | null; alteracao: AlteracaoFoto; aoAlterar: (a: AlteracaoFoto) => void;
}) {
  const entrada = useRef<HTMLInputElement>(null);
  const [preparando, setPreparando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const previaAnterior = useRef<string | null>(null);

  // Libera a memória da prévia anterior quando troca ou ao sair
  useEffect(() => {
    const atual = alteracao?.tipo === 'nova' ? alteracao.previa : null;
    if (previaAnterior.current && previaAnterior.current !== atual) URL.revokeObjectURL(previaAnterior.current);
    previaAnterior.current = atual;
  }, [alteracao]);
  useEffect(() => () => { if (previaAnterior.current) URL.revokeObjectURL(previaAnterior.current); }, []);

  const mostrandoNova = alteracao?.tipo === 'nova';
  const removida = alteracao?.tipo === 'remover';
  const url = mostrandoNova ? alteracao.previa : removida ? null : (fotoAtualUrl ?? null);

  async function escolher(e: React.ChangeEvent<HTMLInputElement>) {
    const arquivo = e.target.files?.[0];
    e.target.value = '';   // permite escolher o mesmo arquivo de novo
    if (!arquivo) return;
    const problema = validarArquivoDeFoto(arquivo);
    if (problema) { setErro(problema); return; }
    setErro(null); setPreparando(true);
    try {
      const [media, miniaturaBlob] = await Promise.all([reduzirImagem(arquivo, LADO_MEDIA), reduzirImagem(arquivo, LADO_MINIATURA)]);
      aoAlterar({ tipo: 'nova', media, miniatura: miniaturaBlob, previa: URL.createObjectURL(media) });
    } catch (ex) {
      setErro((ex as Error).message);
    } finally { setPreparando(false); }
  }

  return (
    <div className="foto-produto-campo" style={{ display: 'flex', gap: 14, alignItems: 'center', flexWrap: 'wrap' }}>
      <div style={{ width: 120, height: 120 }}>
        {url
          ? <img src={url} alt={`Foto de ${nome || 'produto'}`} style={{ width: 120, height: 120, objectFit: 'cover', borderRadius: 10, border: '1px solid var(--border)', display: 'block' }} />
          : <MiniaturaProduto nome={nome} tamanho={120} />}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>
        <input ref={entrada} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={escolher} data-testid="foto-arquivo" />
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="btn-secondary" disabled={preparando} onClick={() => entrada.current?.click()} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Camera size={14} /> {preparando ? 'Preparando a foto…' : url ? 'Trocar foto' : 'Adicionar foto'}
          </button>
          {url && (
            <button type="button" className="btn-ghost" disabled={preparando} onClick={() => { setErro(null); aoAlterar(mostrandoNova && fotoAtualUrl ? null : { tipo: 'remover' }); }}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--red)' }}>
              <Trash2 size={14} /> Remover
            </button>
          )}
        </div>
        <span style={{ fontSize: 11.5, color: 'var(--text-3)' }}>JPG, PNG ou WebP. A foto é reduzida automaticamente.</span>
        {removida && <span style={{ fontSize: 12, color: 'var(--yellow)' }}>A foto será removida ao salvar.</span>}
        {mostrandoNova && <span style={{ fontSize: 12, color: 'var(--green)' }}>Nova foto pronta: será enviada ao salvar.</span>}
        {erro && <span role="alert" style={{ fontSize: 12.5, color: 'var(--red)' }}>{erro}</span>}
      </div>
    </div>
  );
}
