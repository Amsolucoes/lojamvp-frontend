import { CABECALHO_CORRELATION, CABECALHO_LOJA, novoCorrelationId } from '../observabilidade/correlationId';
import { definirLoja } from '../observabilidade/sentry';

const BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:5000';

function getToken(): string | null {
  try {
    const sessao = localStorage.getItem('loja:sessao');
    return sessao ? JSON.parse(sessao).token : null;
  } catch { return null; }
}

function logout() {
  localStorage.removeItem('loja:sessao');
  window.location.href = '/';
}

// Registra a loja do usuário (devolvida pela API) para marcar os erros no Sentry.
function registrarLoja(res: Response) {
  const loja = res.headers.get(CABECALHO_LOJA);
  if (loja) definirLoja(loja);
}

// Erros do servidor (5xx) mostram o código de suporte: é o id que a API gravou em todos os logs daquela chamada.
function mensagemDeErro(mensagem: string, status: number, idEnviado: string, res: Response) {
  const codigo = res.headers.get(CABECALHO_CORRELATION) ?? idEnviado;
  return status >= 500 ? { texto: `${mensagem} (Código de suporte: ${codigo})`, codigo } : { texto: mensagem, codigo };
}

async function request<T>(
  method: string,
  path: string,
  body?: unknown,
): Promise<T> {
  const token = getToken();
  const idEnviado = novoCorrelationId();
  // Upload de arquivo (FormData): o navegador monta o Content-Type (multipart + boundary); forçar application/json quebraria o envio.
  const ehFormulario = typeof FormData !== 'undefined' && body instanceof FormData;

  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, {
      method,
      headers: {
        ...(ehFormulario ? {} : { 'Content-Type': 'application/json' }),
        [CABECALHO_CORRELATION]: idEnviado,
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: ehFormulario ? (body as FormData) : body ? JSON.stringify(body) : undefined,
    });
  } catch {
    // fetch() lançou antes de qualquer resposta chegar — sem internet, servidor
    // fora do ar, ou erro de rede/CORS. Não existe um "res" pra inspecionar aqui.
    throw new Error('Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.');
  }

  registrarLoja(res);

  // Token expirado ou inválido — faz logout automático
  if (res.status === 401) {
    logout();
    throw new Error('Sessão expirada. Faça login novamente.');
  }

  if (res.status === 204) return undefined as T;

  let data: any = null;
  try {
    data = await res.json();
  } catch {
    // Corpo vazio ou não-JSON (ex: página de erro de um proxy) — segue sem dados.
  }

  if (!res.ok) {
    const { texto, codigo } = mensagemDeErro(data?.erro ?? data?.mensagem ?? data?.title ?? `Erro ${res.status}. Tente novamente.`, res.status, idEnviado, res);
    const err = new Error(texto) as Error & { bloqueado?: boolean; status?: number; correlationId?: string; codigo?: string };
    err.bloqueado = data?.bloqueado === true;
    if (typeof data?.codigo === 'string') err.codigo = data.codigo;   // ex.: "email_nao_confirmado"
    err.status = res.status;
    err.correlationId = codigo;
    throw err;
  }

  return data as T;
}

// Pra respostas binárias (PDF, etc.) — não tenta fazer parse de JSON no corpo.
async function downloadBlob(path: string): Promise<Blob> {
  const token = getToken();
  const idEnviado = novoCorrelationId();

  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, {
      headers: { [CABECALHO_CORRELATION]: idEnviado, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    });
  } catch {
    throw new Error('Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.');
  }

  registrarLoja(res);

  if (res.status === 401) {
    logout();
    throw new Error('Sessão expirada. Faça login novamente.');
  }

  if (!res.ok) {
    let mensagem = `Erro ${res.status}. Tente novamente.`;
    try {
      const data = await res.json();
      mensagem = data?.erro ?? data?.title ?? mensagem;
    } catch {}
    const { texto, codigo } = mensagemDeErro(mensagem, res.status, idEnviado, res);
    throw Object.assign(new Error(texto), { status: res.status, correlationId: codigo });
  }

  return res.blob();
}

export const api = {
  get:      <T>(path: string)                => request<T>('GET',    path),
  post:     <T>(path: string, body: unknown) => request<T>('POST',   path, body),
  put:      <T>(path: string, body: unknown) => request<T>('PUT',    path, body),
  patch:    <T>(path: string, body: unknown) => request<T>('PATCH',  path, body),
  delete:   <T>(path: string)               => request<T>('DELETE', path),
  upload:   <T>(path: string, form: FormData) => request<T>('POST',  path, form),
  download: (path: string)                  => downloadBlob(path),
};