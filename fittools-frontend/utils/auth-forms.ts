// Regras dos formulários de autenticação (Fase 6). Funções puras: sem Vue/Nuxt, testáveis em Node.

import type { AuthResponse, User } from '../types/api'
import { isApiError } from './api-client'

/** Para onde ir depois de entrar quando não há (ou não vale) o parâmetro `redirect`. */
export const DEFAULT_AFTER_LOGIN = '/perfil'

/** Páginas de autenticação: voltar para elas depois de entrar criaria um laço. */
const AUTH_PAGES = ['/login', '/registro']

/** Endereço fictício só para conferir se um caminho continua no nosso site. */
const PROBE_ORIGIN = 'http://fittools.invalid'

const MAX_REDIRECT_LENGTH = 2000

/**
 * Devolve o destino do `?redirect=` SOMENTE se for um caminho interno do site; senão, o padrão.
 * Evita o "redirecionamento aberto": um link `/login?redirect=//site-falso.com` não pode levar
 * quem acabou de digitar a senha para outro domínio.
 *
 * Aceita só texto que começa com uma barra e NÃO com duas (`//`) nem com barra e contrabarra
 * (`/\`, que os navegadores tratam como `//`). Recusa espaços e caracteres de controle (tab e
 * quebra de linha são removidos pelo navegador, então `/<tab>/site.com` viraria `//site.com`),
 * confere de novo pela análise de URL e não devolve as próprias páginas de login e cadastro.
 */
export function safeRedirect(raw: unknown, fallback: string = DEFAULT_AFTER_LOGIN): string {
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > MAX_REDIRECT_LENGTH) return fallback
  if (!/^\/(?![/\\])/.test(raw)) return fallback
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u0020\u007f\\]/.test(raw)) return fallback

  let url: URL
  try {
    url = new URL(raw, PROBE_ORIGIN)
  } catch {
    return fallback
  }
  if (url.origin !== PROBE_ORIGIN) return fallback

  // O roteador ignora maiúsculas e decodifica o caminho ("/LOGIN" e "/%6Cogin" abrem o login)
  const path = url.pathname
  let decoded: string
  try {
    decoded = decodeURIComponent(path)
  } catch {
    decoded = path
  }
  const normalized = decoded.toLowerCase()
  if (AUTH_PAGES.some(page => normalized === page || normalized.startsWith(`${page}/`))) return fallback

  return `${path}${url.search}${url.hash}`
}

export interface LoginValues {
  email: string
  password: string
}

export type LoginField = keyof LoginValues

export type LoginErrors = Partial<Record<LoginField, string>>

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const EMAIL_MAX_LENGTH = 255
export const PASSWORD_MIN_LENGTH = 8

/** Mensagem de erro do email (login e cadastro), ou null se for aceitável. */
export function validateEmail(raw: string): string | null {
  const email = raw.trim()
  if (email === '') return 'Informe seu email.'
  if (email.length > EMAIL_MAX_LENGTH || !EMAIL_PATTERN.test(email)) {
    return 'Digite um email válido, como nome@exemplo.com.'
  }
  return null
}

/** Erros do formulário de login por campo. Objeto vazio = pode enviar. */
export function validateLogin(values: LoginValues): LoginErrors {
  const errors: LoginErrors = {}

  const emailError = validateEmail(values.email)
  if (emailError) errors.email = emailError

  if (values.password === '') errors.password = 'Informe sua senha.'
  else if (Array.from(values.password).length < PASSWORD_MIN_LENGTH) {
    errors.password = `A senha tem pelo menos ${PASSWORD_MIN_LENGTH} caracteres.`
  }

  return errors
}

export const INVALID_CREDENTIALS_MESSAGE = 'Email ou senha incorretos. Confira os dados e tente novamente.'

export interface LoginFailure {
  /** Mensagem geral, exibida abaixo do formulário. */
  message: string
  /** Mensagens que a API devolveu para campos específicos. */
  fields: LoginErrors
  /** Credenciais erradas: o formulário limpa a senha e leva o foco a ela. */
  wrongCredentials: boolean
}

/** Traduz o erro da API para o que o formulário de login mostra. Nunca expõe texto técnico. */
export function describeLoginError(error: unknown): LoginFailure {
  if (!isApiError(error)) {
    return {
      message: 'Ocorreu um erro inesperado. Tente novamente.',
      fields: {},
      wrongCredentials: false
    }
  }

  // Um 401 no login significa credenciais incorretas (nunca "sessão expirada"). A API usa a
  // mesma resposta para email inexistente e senha errada, e o texto também não os distingue.
  if (error.kind === 'unauthorized') {
    return { message: INVALID_CREDENTIALS_MESSAGE, fields: {}, wrongCredentials: true }
  }

  const fields: LoginErrors = {}
  if (error.kind === 'validation' && error.fields) {
    if (error.fields.email) fields.email = error.fields.email
    if (error.fields.password) fields.password = error.fields.password
  }

  // 429 traz "Tente novamente em N minutos"; 5xx e rede já vêm com texto seguro em português
  return { message: error.message, fields, wrongCredentials: false }
}

export interface LoginDeps {
  /** Chamada `POST` da API (o `useApi().post`). */
  post: (path: string, body: object) => Promise<AuthResponse>
  /** Guarda a sessão (o `userStore.login`). */
  onLogin: (token: string, user: User) => void
}

export type LoginOutcome =
  | { status: 'invalid'; errors: LoginErrors }
  | { status: 'failed'; failure: LoginFailure }
  | { status: 'success'; user: User; redirectTo: string }

/**
 * Fluxo do login: valida, chama `POST /api/v1/auth/login` e, se der certo, guarda a sessão e
 * devolve para onde ir. Só envia `email` (sem espaços nas pontas) e `password` (como digitada).
 */
export async function submitLogin(
  deps: LoginDeps,
  values: LoginValues,
  redirectParam: unknown
): Promise<LoginOutcome> {
  const errors = validateLogin(values)
  if (Object.keys(errors).length > 0) return { status: 'invalid', errors }

  try {
    const { token, user } = await deps.post('/api/v1/auth/login', {
      email: values.email.trim(),
      password: values.password
    })
    deps.onLogin(token, user)
    return { status: 'success', user, redirectTo: safeRedirect(redirectParam) }
  } catch (error) {
    return { status: 'failed', failure: describeLoginError(error) }
  }
}