// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  LIMITE_FOTO_ESCOLHIDA_BYTES, LIMITE_FOTO_ENVIO_BYTES, dimensoesReduzidas, enviarAlteracaoDaFoto, lojaTemFotos, montarFormularioDaFoto, reduzirImagem, validarArquivoDeFoto,
} from './fotoProduto';

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const arquivo = (tipo: string, tamanho = 1000) => ({ type: tipo, size: tamanho, name: 'f' }) as unknown as File;

describe('dimensoesReduzidas', () => {
  it('reduz mantendo a proporção pelo lado maior', () => {
    expect(dimensoesReduzidas(4000, 3000, 800)).toEqual({ largura: 800, altura: 600 });
    expect(dimensoesReduzidas(3000, 4000, 800)).toEqual({ largura: 600, altura: 800 });
  });
  it('não aumenta imagem pequena', () => {
    expect(dimensoesReduzidas(300, 200, 800)).toEqual({ largura: 300, altura: 200 });
  });
  it('nunca devolve lado zero', () => {
    expect(dimensoesReduzidas(10000, 10, 160)).toEqual({ largura: 160, altura: 1 });
  });
});

describe('validarArquivoDeFoto', () => {
  it('aceita JPG, PNG e WebP', () => {
    for (const t of ['image/jpeg', 'image/png', 'image/webp']) expect(validarArquivoDeFoto(arquivo(t))).toBeNull();
  });
  it('recusa o que não é foto', () => {
    expect(validarArquivoDeFoto(arquivo('application/pdf'))).toMatch(/JPG, PNG ou WebP/);
    expect(validarArquivoDeFoto(arquivo('image/gif'))).toMatch(/JPG, PNG ou WebP/);
  });
  it('recusa foto maior que o limite da escolha (as fotos do celular são reduzidas depois)', () => {
    expect(validarArquivoDeFoto(arquivo('image/jpeg', LIMITE_FOTO_ESCOLHIDA_BYTES + 1))).toMatch(/10 MB/);
    expect(validarArquivoDeFoto(arquivo('image/jpeg', LIMITE_FOTO_ESCOLHIDA_BYTES))).toBeNull();
  });
});

describe('montarFormularioDaFoto', () => {
  it('leva a versão média e a miniatura com os nomes que a API espera', () => {
    const form = montarFormularioDaFoto(new Blob(['a'], { type: 'image/webp' }), new Blob(['b'], { type: 'image/webp' }));
    expect((form.get('media') as File).name).toBe('media.webp');
    expect((form.get('miniatura') as File).name).toBe('miniatura.webp');
  });
});

describe('reduzirImagem', () => {
  function simularNavegador(largura: number, altura: number, blob: Blob | null) {
    const desenhos: number[][] = [];
    vi.stubGlobal('createImageBitmap', vi.fn(async () => ({ width: largura, height: altura, close: vi.fn() })));
    vi.spyOn(document, 'createElement').mockImplementation(((tag: string) => {
      if (tag !== 'canvas') return document.createElementNS('http://www.w3.org/1999/xhtml', tag);
      return {
        width: 0, height: 0,
        getContext: () => ({ drawImage: (_i: unknown, _x: number, _y: number, w: number, h: number) => desenhos.push([w, h]) }),
        toBlob: (cb: (b: Blob | null) => void) => cb(blob),
      } as unknown as HTMLCanvasElement;
    }) as typeof document.createElement);
    return desenhos;
  }

  it('desenha na dimensão reduzida e devolve o arquivo em WebP', async () => {
    const desenhos = simularNavegador(4000, 3000, new Blob(['x'], { type: 'image/webp' }));
    const saida = await reduzirImagem(arquivo('image/jpeg'), 800);
    expect(desenhos[0]).toEqual([800, 600]);
    expect(saida.type).toBe('image/webp');
  });

  it('falha com mensagem clara se o navegador não consegue gerar a imagem', async () => {
    simularNavegador(100, 100, null);
    await expect(reduzirImagem(arquivo('image/png'), 800)).rejects.toThrow(/não foi possível/i);
  });

  it('recusa se a versão reduzida ainda passar do limite de envio', async () => {
    simularNavegador(100, 100, new Blob([new Uint8Array(LIMITE_FOTO_ENVIO_BYTES + 1)], { type: 'image/webp' }));
    await expect(reduzirImagem(arquivo('image/png'), 800)).rejects.toThrow(/2 MB/);
  });
});

describe('enviarAlteracaoDaFoto', () => {
  it('sem alteração não chama a API', async () => {
    const { api } = await import('../services/api');
    const put = vi.spyOn(api, 'put'); const del = vi.spyOn(api, 'delete');
    await enviarAlteracaoDaFoto('p1', null);
    expect(put).not.toHaveBeenCalled(); expect(del).not.toHaveBeenCalled();
  });

  it('foto nova: PUT multipart com media e miniatura', async () => {
    const { api } = await import('../services/api');
    const put = vi.spyOn(api, 'put').mockResolvedValue({} as never);
    await enviarAlteracaoDaFoto('p1', { tipo: 'nova', media: new Blob(['a']), miniatura: new Blob(['b']), previa: 'blob:x' });
    expect(put).toHaveBeenCalledTimes(1);
    expect(put.mock.calls[0][0]).toBe('/api/produtos/p1/foto');
    const corpo = put.mock.calls[0][1] as FormData;
    expect(corpo.get('media')).not.toBeNull(); expect(corpo.get('miniatura')).not.toBeNull();
  });

  it('remover: DELETE da foto', async () => {
    const { api } = await import('../services/api');
    const del = vi.spyOn(api, 'delete').mockResolvedValue(undefined as never);
    await enviarAlteracaoDaFoto('p9', { tipo: 'remover' });
    expect(del).toHaveBeenCalledWith('/api/produtos/p9/foto');
  });
});

describe('lojaTemFotos', () => {
  it('só é verdadeiro quando algum produto tem miniatura', () => {
    expect(lojaTemFotos([{}, { fotoMiniaturaUrl: null }])).toBe(false);
    expect(lojaTemFotos([{}, { fotoMiniaturaUrl: 'https://x/mini.webp' }])).toBe(true);
  });
});
