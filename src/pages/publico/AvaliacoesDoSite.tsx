import { useEffect, useState } from 'react';
import { api } from '../../services/api';
import { estrelasDaNota, mesAno, rotuloMedia, rotuloTotal, type AvaliacoesDoSite as Dados } from '../../utils/avaliacoesSite';

const VISIVEIS_INICIAL = 3;

const CSS = `
.chac-aval-resumo { display: flex; align-items: baseline; gap: 10px; flex-wrap: wrap; margin: 0 0 14px; color: var(--chac-ink-soft); font-size: 14px; }
.chac-aval-media { font-family: 'Zilla Slab', serif; font-weight: 700; font-size: 28px; color: var(--chac-ink); }
.chac-aval-estrelas { color: var(--chac-terra, #c0603f); letter-spacing: 2px; font-size: 16px; }
.chac-aval-lista { display: grid; gap: 12px; }
.chac-aval-item { background: var(--chac-panel); border: 1px solid var(--chac-line); border-radius: 12px; padding: 14px 16px; }
.chac-aval-topo { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; font-size: 12.5px; color: var(--chac-ink-soft); }
.chac-aval-texto { margin: 8px 0 0; font-size: 14.5px; line-height: 1.5; color: var(--chac-ink); overflow-wrap: anywhere; }
.chac-aval-mais { margin-top: 14px; background: transparent; border: 1px solid var(--chac-line); border-radius: 10px; padding: 9px 16px; cursor: pointer; font-size: 13.5px; color: var(--chac-green); width: 100%; }
`;

// Avaliações dos hóspedes no site público. Sem avaliações (ou se a consulta falhar) a seção simplesmente não aparece.
export function AvaliacoesDoSite({ slug }: { slug: string }) {
  const [dados, setDados] = useState<Dados | null>(null);
  const [verTodas, setVerTodas] = useState(false);

  useEffect(() => {
    let ativo = true;
    async function carregar() {
      try {
        const d = await api.get<Dados>(`/api/publico/${slug}/chacara/avaliacoes`);
        if (ativo) setDados(d);
      } catch {
        if (ativo) setDados(null);
      }
    }
    void carregar();
    return () => { ativo = false; };
  }, [slug]);

  if (!dados || dados.total === 0) return null;

  const mostrar = verTodas ? dados.itens : dados.itens.slice(0, VISIVEIS_INICIAL);
  return (
    <section className="chac-section" id="avaliacoes">
      <style>{CSS}</style>
      <h2 className="chac-heading">O que dizem nossos hóspedes</h2>
      <p className="chac-aval-resumo">
        {dados.media != null && <span className="chac-aval-media">{rotuloMedia(dados.media)}</span>}
        {dados.media != null && <span className="chac-aval-estrelas" aria-hidden="true">{estrelasDaNota(dados.media)}</span>}
        <span>{rotuloTotal(dados.total)}</span>
      </p>
      <div className="chac-aval-lista">
        {mostrar.map((a, i) => (
          <article key={`${a.nome}-${a.data}-${i}`} className="chac-aval-item">
            <div className="chac-aval-topo">
              <span><strong>{a.nome}</strong> · {mesAno(a.data)}</span>
              <span className="chac-aval-estrelas" aria-label={`Nota ${a.nota} de 5`}>{estrelasDaNota(a.nota)}</span>
            </div>
            {a.comentario && <p className="chac-aval-texto">“{a.comentario}”</p>}
          </article>
        ))}
      </div>
      {!verTodas && dados.itens.length > VISIVEIS_INICIAL && (
        <button type="button" className="chac-aval-mais" onClick={() => setVerTodas(true)}>
          Ver mais avaliações ({dados.itens.length - VISIVEIS_INICIAL})
        </button>
      )}
    </section>
  );
}
