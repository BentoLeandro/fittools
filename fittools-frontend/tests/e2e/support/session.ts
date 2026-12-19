import { createHmac } from 'node:crypto'
import type { BrowserContext } from '@playwright/test'
import { AUTH_TOKEN_KEY, TEST_JWT_SECRET, type ProfileUser } from './test-env'

// Sessao pronta para os testes que precisam de um usuario logado sem passar pela tela de login
// (o login pela tela gasta as tentativas do rate limit do backend de teste).

const base64url = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url')

/**
 * JWT HS256 igual ao que o backend emite (`signJWT`: user_id, email, iat, exp), assinado com o
 * segredo do backend de TESTE. O backend o valida de verdade: so vale para um usuario que existe
 * no banco de teste e so nesse backend.
 */
export function signTestToken(user: Pick<ProfileUser, 'id' | 'email'>, expiresInSeconds = 60 * 60): string {
  const now = Math.floor(Date.now() / 1000)
  const header = base64url({ alg: 'HS256', typ: 'JWT' })
  // expiresInSeconds negativo gera um token ja vencido (assinatura valida, prazo vencido)
  const payload = base64url({ user_id: user.id, email: user.email, iat: now, exp: now + expiresInSeconds })
  const signature = createHmac('sha256', TEST_JWT_SECRET).update(`${header}.${payload}`).digest('base64url')
  return `${header}.${payload}.${signature}`
}

/**
 * Deixa o navegador "logado" como `user`: o token fica no localStorage antes de qualquer script da
 * pagina rodar, e o frontend restaura a sessao sozinho (plugins/auth-init.ts busca /users/me).
 * Chame antes do primeiro `page.goto`.
 */
export async function signInAs(
  context: BrowserContext,
  user: Pick<ProfileUser, 'id' | 'email'>,
  expiresInSeconds?: number
): Promise<void> {
  await storeToken(context, signTestToken(user, expiresInSeconds))
}

/** Poe um texto qualquer como token no localStorage (para testar token invalido). */
export async function storeToken(context: BrowserContext, token: string): Promise<void> {
  await context.addInitScript(
    ({ key, value }) => {
      window.localStorage.setItem(key, value)
    },
    { key: AUTH_TOKEN_KEY, value: token }
  )
}
