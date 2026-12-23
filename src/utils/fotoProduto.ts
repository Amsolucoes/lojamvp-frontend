import { api } from '../services/api';

// Foto do produto: a imagem é reduzida no navegador (versão média e miniatura) antes de ir para a API,
// que guarda as duas no armazenamento da loja. O servidor não processa imagem.
export const LIMITE_FOTO_ESCOLHIDA_BYTES = 10 * 1024 * 1024;   // foto de celular pode ser grande: é reduzida aqui mesmo
export const LIMITE_FOTO_ENVIO_BYTES = 2 * 1024 * 1024;        // o que sobe para a API (cada versão)
export const LADO_MEDIA = 800;
export const LADO_MINIATURA = 160;
const TIPOS_ACEITOS = ['image/jpeg', 'image/png', 'image/webp'];

// Reduz mantendo a proporção pelo lado maior; nunca aumenta nem devolve lado zero.
export function dimensoesReduzidas(largura: number, altura: number, ladoMaximo: number): { largura: number; altura: number } {
  const escala = Math.min(1, ladoMaximo / Math.max(largura, altura));
  return { largura: Math.max(1, Math.round(largura * escala)), altura: Math.max(1, Math.round(altura * escala)) };
}

export function validarArquivoDeFoto(arquivo: File): string | null {
  if (!TIPOS_ACEITOS.includes(arquivo.type)) return 'Use uma foto em JPG, PNG ou WebP.';
  if (arquivo.size > LIMITE_FOTO_ESCOLHIDA_BYTES) return 'A foto é muito grande (máximo de 10 MB). Escolha uma menor.';
  return null;
}

export async function reduzirImagem(arquivo: File, ladoMaximo: number, qualidade = 0.82): Promise<Blob> {
  const imagem = await createImageBitmap(arquivo);
  try {
    const { largura, altura } = dimensoesReduzidas(imagem.width, imagem.height, ladoMaximo);
    const canvas = document.createElement('canvas');
    canvas.width = largura;
    canvas.height = altura;
    const contexto = canvas.getContext('2d');
    if (!contexto) throw new Error('Não foi possível preparar a foto neste navegador.');
    contexto.drawImage(imagem, 0, 0, largura, altura);
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/webp', qualidade));
    if (!blob) throw new Error('Não foi possível preparar a foto neste navegador.');
    if (blob.size > LIMITE_FOTO_ENVIO_BYTES) throw new Error('A foto continua maior que 2 MB depois de reduzida. Escolha outra.');
    return blob;
  } finally {
    imagem.close?.();
  }
}

export function montarFormularioDaFoto(media: Blob, miniatura: Blob): FormData {
  const form = new FormData();
  form.append('media', new File([media], 'media.webp', { type: 'image/webp' }));
  form.append('miniatura', new File([miniatura], 'miniatura.webp', { type: 'image/webp' }));
  return form;
}

// Mudança de foto pedida no cadastro: escolheu uma nova, pediu para remover, ou nenhuma (null).
export type AlteracaoFoto =
  | { tipo: 'nova'; media: Blob; miniatura: Blob; previa: string }
  | { tipo: 'remover' }
  | null;

// Depois de salvar o produto: envia a foto nova ou remove a atual.
export async function enviarAlteracaoDaFoto(produtoId: string, alteracao: AlteracaoFoto): Promise<void> {
  if (!alteracao) return;
  if (alteracao.tipo === 'remover') { await api.delete(`/api/produtos/${produtoId}/foto`); return; }
  await api.put(`/api/produtos/${produtoId}/foto`, montarFormularioDaFoto(alteracao.media, alteracao.miniatura));
}

// A coluna/miniatura de foto só aparece nas telas se a loja já tem alguma foto cadastrada.
export const lojaTemFotos = (produtos: { fotoMiniaturaUrl?: string | null }[]): boolean => produtos.some(p => !!p.fotoMiniaturaUrl);
