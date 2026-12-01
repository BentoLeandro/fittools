// Regras do formulário de cadastro (Task 6.2). Funções puras: sem Vue/Nuxt, testáveis em Node.
// Espelham o que a API exige (backend/src/schemas/auth.schema.ts), para a pessoa ver o erro antes
// de enviar; quem decide de verdade é sempre o servidor.

import type { AuthResponse, User } from '../types/api'
import { isApiError } from './api-client'
import { PASSWORD_MIN_LENGTH, safeRedirect, validateEmail } from './auth-forms'

export interface RegisterValues {
  name: string
  email: string
  password: string
}

export type RegisterField = keyof RegisterValues

export type RegisterErrors = Partial<Record<RegisterField, string>>

export const NAME_MIN_LENGTH = 2
export const NAME_MAX_LENGTH = 100

/** O bcrypt do servidor só usa os 72 primeiros bytes da senha (ver backend: auth.service.ts). */
export const PASSWORD_MAX_BYTES = 72

/** Letras de qualquer idioma, espaço, hífen e apóstrofo (reto ou curvo, do teclado do iPhone). */
const NAME_PATTERN = /^\p{L}[\p{L}\p{M}'’ -]*$/u

/** Como o servidor guarda o nome: acentos juntos (NFC), sem espaços nas pontas nem repetidos. */
export function normalizeName(name: string): string {
  return name.normalize('NFC').trim().replace(/\s+/g, ' ')
}

export function passwordByteLength(password: string): number {
  return new TextEncoder().encode(password.normalize('NFC')).length
}

export interface PasswordRequirements {
  length: boolean
  upper: boolean
  lower: boolean
  digit: boolean
}

export function checkPasswordRequirements(password: string): PasswordRequirements {
  const value = password.normalize('NFC')
  return {
    length: Array.from(value).length >= PASSWORD_MIN_LENGTH,
    upper: /\p{Lu}/u.test(value),
    lower: /\p{Ll}/u.test(value),
    digit: /\p{Nd}/u.test(value)
  }
}

export type PasswordStrengthLevel = 'empty' | 'weak' | 'medium' | 'strong'

export interface PasswordStrength {
  level: PasswordStrengthLevel
  /** 0 a 3: quantos segmentos da barra ficam acesos. */
  score: 0 | 1 | 2 | 3
  label: string
  /** Aviso extra (senha comum, sequência), quando houver. */
  hint?: string
  requirements: PasswordRequirements
}

/** Senhas que cumprem as regras, mas estão entre as primeiras que um atacante tenta. */
const COMMON_PASSWORDS = new Set([
  'senha123', 'senha1234', 'senha12345', 'senha@123', 'password1', 'password123', 'qwerty123', 'qwerty1234',
  'abc12345', 'abcd1234', 'abcde123', 'admin123', 'admin1234', 'brasil123', 'brasil1234', 'mudar123',
  'teste123', 'teste1234', 'bemvindo1', 'welcome1', 'welcome123', 'letmein123', '1q2w3e4r', 'q1w2e3r4'
])

/** Sequências fáceis de adivinhar (números e teclas em ordem) e o mesmo caractere repetido. */
const WEAK_PATTERN = /(0123|1234|2345|3456|4567|5678|6789|abcd|qwer|asdf|zxcv)|(.)\2{3,}/i

const LABELS: Record<PasswordStrengthLevel, string> = {
  empty: 'Digite uma senha',
  weak: 'fraca',
  medium: 'média',
  strong: 'forte'
}

/**
 * Força da senha: um guia para a pessoa, não uma garantia. Fraca = ainda não cumpre as regras do
 * servidor, ou é comum ou tem sequência óbvia. Média = cumpre as regras. Forte = cumpre as regras e
 * tem 12 caracteres ou mais com símbolo (ou 16 ou mais).
 */
export function passwordStrength(password: string): PasswordStrength {
  const requirements = checkPasswordRequirements(password)
  if (password === '') return { level: 'empty', score: 0, label: LABELS.empty, requirements }

  const meetsRules = requirements.length && requirements.upper && requirements.lower && requirements.digit
  if (!meetsRules) return { level: 'weak', score: 1, label: LABELS.weak, requirements }

  const value = password.normalize('NFC')
  if (COMMON_PASSWORDS.has(value.toLowerCase()) || WEAK_PATTERN.test(value)) {
    return {
      level: 'weak',
      score: 1,
      label: LABELS.weak,
      hint: 'Evite senhas comuns e sequências como 1234 ou abcd.',
      requirements
    }
  }

  const size = Array.from(value).length
  const hasSymbol = /[^\p{L}\p{N}]/u.test(value)
  if (size >= 16 || (size >= 12 && hasSymbol)) return { level: 'strong', score: 3, label: LABELS.strong, requirements }
  return { level: 'medium', score: 2, label: LABELS.medium, requirements }
}

function joinPt(parts: string[]): string {
  if (parts.length <= 1) return parts.join('')
  return `${parts.slice(0, -1).join(', ')} e ${parts[parts.length - 1]}`
}

/** Erros do cadastro por campo. Objeto vazio = pode enviar. */
export function validateRegister(values: RegisterValues): RegisterErrors {
  const errors: RegisterErrors = {}

  const name = normalizeName(values.name)
  if (name === '') errors.name = 'Informe seu nome.'
  else if (name.length < NAME_MIN_LENGTH) errors.name = `O nome precisa ter pelo menos ${NAME_MIN_LENGTH} letras.`
  else if (name.length > NAME_MAX_LENGTH) errors.name = `O nome pode ter no máximo ${NAME_MAX_LENGTH} caracteres.`
  else if (!NAME_PATTERN.test(name)) errors.name = 'Use apenas letras, espaços, hífens e apóstrofos no nome.'

  const emailError = validateEmail(values.email)
  if (emailError) errors.email = emailError

  if (values.password === '') errors.password = 'Crie uma senha.'
  else {
    const r = checkPasswordRequirements(values.password)
    const missing: string[] = []
    if (!r.length) missing.push(`pelo menos ${PASSWORD_MIN_LENGTH} caracteres`)
    if (!r.upper) missing.push('uma letra maiúscula')
    if (!r.lower) missing.push('uma letra minúscula')
    if (!r.digit) missing.push('um número')
    if (missing.length > 0) errors.password = `A senha precisa ter ${joinPt(missing)}.`
    else if (passwordByteLength(values.password) > PASSWORD_MAX_BYTES) {
      errors.password = `A senha é longa demais: o máximo é ${PASSWORD_MAX_BYTES} bytes (cerca de ${PASSWORD_MAX_BYTES} caracteres sem acentos).`
    }
  }

  return errors
}

export const EMAIL_TAKEN_MESSAGE = 'Este email já está cadastrado. Entre na sua conta ou use outro email.'

export interface RegisterFailure {
  /** Mensagem geral, exibida abaixo do formulário. */
  message: string
  /** Mensagens por campo (da API). */
  fields: RegisterErrors
  /** O email já tem conta: o formulário leva o foco ao campo e oferece o login. */
  emailTaken: boolean
}

/** Traduz o erro da API para o que o formulário de cadastro mostra. Nunca expõe texto técnico. */
export function describeRegisterError(error: unknown): RegisterFailure {
  if (!isApiError(error)) {
    return { message: 'Ocorreu um erro inesperado. Tente novamente.', fields: {}, emailTaken: false }
  }

  if (error.kind === 'conflict') {
    return { message: '', fields: { email: EMAIL_TAKEN_MESSAGE }, emailTaken: true }
  }

  const fields: RegisterErrors = {}
  if (error.kind === 'validation' && error.fields) {
    if (error.fields.name) fields.name = error.fields.name
    if (error.fields.email) fields.email = error.fields.email
    if (error.fields.password) fields.password = error.fields.password
  }
  const hasFieldErrors = Object.keys(fields).length > 0

  // 429 traz "Tente novamente em N minutos"; 5xx e rede já vêm com texto seguro em português
  return {
    message: hasFieldErrors ? 'Confira os campos destacados e tente novamente.' : error.message,
    fields,
    emailTaken: false
  }
}

export interface RegisterDeps {
  /** Chamada `POST` da API (o `useApi().post`). */
  post: (path: string, body: object) => Promise<AuthResponse>
  /** Guarda a sessão (o `userStore.login`). */
  onLogin: (token: string, user: User) => void
}

export type RegisterOutcome =
  | { status: 'invalid'; errors: RegisterErrors }
  | { status: 'failed'; failure: RegisterFailure }
  | { status: 'success'; user: User; redirectTo: string }

/**
 * Fluxo do cadastro: valida, chama `POST /api/v1/auth/register` e, se der certo, guarda a sessão e
 * devolve para onde ir. Só envia `name` (normalizado), `email` (sem espaços nas pontas) e `password`.
 */
export async function submitRegister(
  deps: RegisterDeps,
  values: RegisterValues,
  redirectParam: unknown
): Promise<RegisterOutcome> {
  const errors = validateRegister(values)
  if (Object.keys(errors).length > 0) return { status: 'invalid', errors }

  try {
    const { token, user } = await deps.post('/api/v1/auth/register', {
      name: normalizeName(values.name),
      email: values.email.trim(),
      password: values.password
    })
    deps.onLogin(token, user)
    return { status: 'success', user, redirectTo: safeRedirect(redirectParam) }
  } catch (error) {
    return { status: 'failed', failure: describeRegisterError(error) }
  }
}