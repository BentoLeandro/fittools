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
// E2E_BASE_URL (opcional) troca so o endereco do frontend, por exemplo para testar uma copia do site em
// outra porta. Sem a variavel, vale o padrao: http://localhost:3000.
export const FRONTEND_ORIGIN = process.env.E2E_BASE_URL || 'http://localhost:3000'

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

/**
 * Contas com perfil de saude, criadas direto no banco no setup (Task 10.3). Entrar pela tela gastaria
 * as tentativas de login do rate limit, entao o teste entra com um token assinado com o
 * TEST_JWT_SECRET (ver support/session.ts). O `id` e fixo porque o token precisa dele.
 * Os valores sao escolhidos para o resultado das calculadoras nao cair em meio exato (x,5), onde o
 * arredondamento deixaria a conta ambigua.
 */
export interface ProfileUser {
  id: string
  name: string
  email: string
  profile: {
    weight_kg: number
    height_cm: number
    age: number
    sex: 'male' | 'female'
    activity_level: 'sedentary' | 'lightly_active' | 'moderately_active' | 'very_active' | 'extremely_active'
    fitness_goal: 'weight_loss' | 'maintenance' | 'muscle_gain' | 'athletic_performance'
  }
}

/** Adulta: o perfil completo cabe em qualquer calculadora. */
export const PROFILE_USER: ProfileUser = {
  id: '5a0e2c1d-7b1a-4c55-9d3e-0e2b6f1a0001',
  name: 'Perfil Adulta E2E',
  email: `${E2E_EMAIL_PREFIX}perfil-adulta${E2E_EMAIL_DOMAIN}`,
  profile: {
    weight_kg: 72.5,
    height_cm: 168,
    age: 29,
    sex: 'female',
    activity_level: 'lightly_active',
    fitness_goal: 'maintenance'
  }
}

/** Menor de idade (17 anos, aceito no perfil, que vai de 14 a 100): a calculadora de calorias exige 18+. */
export const PROFILE_USER_MINOR: ProfileUser = {
  id: '5a0e2c1d-7b1a-4c55-9d3e-0e2b6f1a0002',
  name: 'Perfil Jovem E2E',
  email: `${E2E_EMAIL_PREFIX}perfil-jovem${E2E_EMAIL_DOMAIN}`,
  profile: { ...PROFILE_USER.profile, age: 17 }
}

/**
 * Contas da pagina /perfil (Task 10.4). Cada teste que SALVA o perfil usa a sua propria conta, porque
 * os testes rodam em paralelo e um perfil alterado por um teste nao pode aparecer em outro. Os testes
 * so de leitura (validacao) dividem a conta `invalid`. O perfil e opcional: `null` = conta sem perfil.
 */
export interface ProfileFormUser {
  id: string
  name: string
  email: string
  profile: ProfileUser['profile'] | null
}

const profileFormUser = (n: number, slug: string, name: string, profile: ProfileFormUser['profile']): ProfileFormUser => ({
  id: `5a0e2c1d-7b1a-4c55-9d3e-0e2b6f1a00${n}`,
  name,
  email: `${E2E_EMAIL_PREFIX}${slug}${E2E_EMAIL_DOMAIN}`,
  profile
})

export const PROFILE_FORM_USERS = {
  /** Sem perfil: cria o primeiro. */
  create: profileFormUser(10, 'form-cria', 'Form Cria E2E', null),
  /** Com perfil completo: atualiza alguns campos. */
  update: profileFormUser(11, 'form-atualiza', 'Form Atualiza E2E', {
    weight_kg: 80,
    height_cm: 180,
    age: 30,
    sex: 'male',
    activity_level: 'moderately_active',
    fitness_goal: 'muscle_gain'
  }),
  /** Com perfil completo: esvazia campos numericos. */
  clear: profileFormUser(12, 'form-esvazia', 'Form Esvazia E2E', {
    weight_kg: 65.5,
    height_cm: 165,
    age: 28,
    sex: 'female',
    activity_level: 'very_active',
    fitness_goal: 'weight_loss'
  }),
  /** Sem perfil: salva os valores minimo e maximo aceitos. */
  bounds: profileFormUser(13, 'form-limites', 'Form Limites E2E', null),
  /** Com perfil: so tenta salvar valores invalidos (nada pode mudar). */
  invalid: profileFormUser(14, 'form-invalido', 'Form Invalido E2E', {
    weight_kg: 65,
    height_cm: 165,
    age: 28,
    sex: 'female',
    activity_level: 'lightly_active',
    fitness_goal: 'maintenance'
  }),
  /** Com perfil: o servidor falha ao salvar e depois volta. */
  serverError: profileFormUser(15, 'form-erro-servidor', 'Form Erro Servidor E2E', {
    weight_kg: 90,
    height_cm: 185,
    age: 40,
    sex: 'male',
    activity_level: 'sedentary',
    fitness_goal: 'athletic_performance'
  })
} as const satisfies Record<string, ProfileFormUser>

/** Chave do token no localStorage (mesmo valor de AUTH_TOKEN_KEY em stores/user.ts). */
export const AUTH_TOKEN_KEY = 'fittools_auth_token'
