import { fileURLToPath } from 'node:url'

// Configuracao compartilhada dos testes E2E (Task 10.2): o playwright.config.ts, o setup do
// banco e os proprios testes leem os mesmos valores daqui.
//
// Decisao: os testes NAO usam o backend nem o banco de desenvolvimento. Eles sobem um backend
// proprio (porta 3101) ligado ao banco `fittools_test`. Motivos:
//  1. o banco `fittools` tem contas reais, que os testes nunca podem tocar;
//  2. o rate limit do backend (login 5 por 15 min, cadastro 3 por hora, por IP) e em memoria:
//     um processo novo a cada execucao comeca com os contadores zerados, e o `npm run dev` do
//     usuario nao gasta nem trava as tentativas dele por causa dos testes;
//  3. nada no codigo de producao precisa ser desligado ou alterado.

/** Endereco da API que o frontend usa (runtimeConfig.public.apiBaseUrl). O navegador do teste desvia estas chamadas. */
export const FRONTEND_API_URL = 'http://localhost:3001'

export const TEST_API_PORT = 3101
export const TEST_API_URL = `http://127.0.0.1:${TEST_API_PORT}`

/** Origem do frontend (CORS do backend de teste). */
export const FRONTEND_ORIGIN = 'http://localhost:3000'

// Credenciais de desenvolvimento do docker-compose.dev.yml (somente uso local).
const DEFAULT_TEST_DATABASE_URL = 'postgresql://fittools:fittools_dev@localhost:5432/fittools_test'

/** Trava de seguranca: os testes APAGAM usuarios; so rodam num banco cujo nome contem "test". */
export function assertIsTestDatabase(url: string): void {
  const name = new URL(url).pathname.replace(/^\//, '')
  if (!/test/i.test(name)) {
    throw new Error(`Recusando rodar os testes E2E no banco "${name}": o nome precisa conter "test".`)
  }
}

export function getTestDatabaseUrl(): string {
  const url = process.env.E2E_DATABASE_URL || DEFAULT_TEST_DATABASE_URL
  assertIsTestDatabase(url)
  return url
}

/** Pasta do backend (usada para subir o servidor, aplicar migrations e semear o banco). */
export const BACKEND_DIR = fileURLToPath(new URL('../../../../fittools-backend', import.meta.url))

/** Segredo so dos testes: tokens emitidos pelo backend de teste nao valem em lugar nenhum. */
export const TEST_JWT_SECRET = 'e2e-somente-para-testes-jwt-secret-0123456789'

/** Todo email criado pelos testes comeca com este prefixo e termina com este dominio (limpeza segura). */
export const E2E_EMAIL_PREFIX = 'e2e-'
export const E2E_EMAIL_DOMAIN = '@exemplo.com'

/** Conta pronta no banco de teste (criada no setup), usada pelos testes de login e de email duplicado. */
export const SEED_USER = {
  name: 'Usuaria E2E',
  email: `${E2E_EMAIL_PREFIX}semente${E2E_EMAIL_DOMAIN}`,
  password: 'SenhaE2e123'
} as const

/** Chave do token no localStorage (mesmo valor de AUTH_TOKEN_KEY em stores/user.ts). */
export const AUTH_TOKEN_KEY = 'fittools_auth_token'
