# Observabilidade do frontend (etapa 1)

Complementa o doc do backend (`docs/observabilidade.md` em `lojamvp-backend`).

## O que existe

- **Tela de erro amigável** (`src/observabilidade/ErrorBoundary.tsx`): se algo quebrar ao desenhar a tela, em vez de tela branca aparece "Algo deu errado" com os botões *Recarregar a página* e *Voltar ao início* e um **código de suporte**. Funciona **com ou sem** Sentry.
- **Sentry (opcional)**: só liga se existir `VITE_SENTRY_DSN`. Sem ela nada é inicializado e o app é idêntico ao de antes.
- **Código de suporte nos erros do servidor**: toda chamada à API envia `X-Correlation-Id`. Se a API responder erro 5xx, a mensagem termina com `(Código de suporte: …)`. Esse código é o `correlationId` que o backend grava em todos os logs da chamada.
- **Loja nos erros**: a API devolve `X-Loja-Id` nas respostas autenticadas; o front usa para marcar a tag `lojaId` do Sentry. O usuário é marcado só pelo **id** (`usuarioId`, lido do token). Nunca nome nem e-mail.

## Variáveis (Vercel → Project → Settings → Environment Variables)

| Variável | Obrigatória? | Para quê |
|---|---|---|
| `VITE_SENTRY_DSN` | **Só para ligar o Sentry** | DSN do projeto **React** no Sentry |
| `VITE_SENTRY_ENVIRONMENT` | não | padrão: `VITE_VERCEL_ENV` (production/preview/development) |
| `VITE_SENTRY_RELEASE` | não | padrão: `VITE_VERCEL_GIT_COMMIT_SHA` |
| `VITE_SENTRY_TRACES_SAMPLE_RATE` | não | 0 a 1, padrão `0.05` |

`VITE_VERCEL_ENV` e `VITE_VERCEL_GIT_COMMIT_SHA` a Vercel cria sozinha quando a opção **"Automatically expose System Environment Variables"** está ligada (Settings → Environment Variables).
Depois de criar/alterar variável é preciso **fazer um novo deploy** (o Vite embute o valor na hora do build).

## Como ligar

1. Em sentry.io crie outro projeto, plataforma **React**, nome `loja-frontend`.
2. Copie o DSN (Settings → Client Keys). Não coloque no repositório nem no chat.
3. Vercel → crie `VITE_SENTRY_DSN` (Production e, se quiser, Preview) → *Redeploy*.

## Privacidade

`sendDefaultPii: false`, **sem Session Replay**, sem corpo de requisição. Antes de enviar, o evento perde headers `Authorization`/cookies, query string e hash das URLs, e-mail/CPF/CNPJ em mensagens viram `[Filtrado]`, campos com nome sensível (senha, token, cpf, e-mail…) são mascarados e `console.*` não vira "migalha".
Ignorados: falha de rede/internet fora, requisição cancelada, `ResizeObserver loop`, erros de resposta 4xx (validações esperadas).

## Como testar

- Sem DSN: `npm run dev` e confira que o app abre normal (nenhuma requisição ao Sentry).
- Tela de erro: no console do navegador, antes de recarregar, rode
  `Storage.prototype.setItem = () => { throw new Error('teste') }` e recarregue — aparece a tela amigável.
- Com DSN (projeto de teste): o mesmo erro aparece em *Issues* no Sentry, com `release`, `environment` e, se logado, `usuarioId`/`lojaId`.
- Automáticos: `npm run test:cobertura` e `npm run build`.

> Custo: o SDK soma cerca de +60 kB gzip ao bundle.
