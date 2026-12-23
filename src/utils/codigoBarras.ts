// Texto do botão "Gerar" (código de barras interno da loja): escrito no celular, e dica ao passar o mouse no computador.
export const TEXTO_GERAR_CODIGO = '"Gerar" cria um código interno da loja (vale para leitor e etiqueta, não para NF-e/marketplace).';

export function dicaDoBotaoGerar(jaTemCodigo: boolean): string {
  return jaTemCodigo
    ? `Apague o código atual para gerar outro. ${TEXTO_GERAR_CODIGO}`
    : TEXTO_GERAR_CODIGO;
}
