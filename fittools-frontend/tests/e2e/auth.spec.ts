import type { Page, Response } from '@playwright/test'
import { expect, gotoHydrated, readToken, test, uniqueEmail, waitForHydration } from './support/fixtures'
import { AUTH_TOKEN_KEY, SEED_USER } from './support/test-env'

// Fluxos de registro, login e logout no navegador (Task 10.2, Requisito 13.10).
//
// Os testes falam com um backend de TESTE ligado ao banco `fittools_test` (ver support/test-env.ts).
// O backend limita por IP: cadastro 3 por hora e login 5 por 15 minutos, e os contadores ficam em
// memoria, zerados a cada `npm run test:e2e`. Por isso cada teste gasta o minimo e a suite inteira
// usa 2 cadastros e 4 logins (sobra 1 de cada para uma repeticao automatica de teste com falha).
// A conta `SEED_USER` ja existe no banco (criada no setup, sem passar pela API).

const NEW_USER = { name: 'Maria da Silva', password: 'SenhaNova123' }

/** Espera a resposta do POST de autenticacao enquanto executa a acao que o dispara (o clique). */
async function postTo(page: Page, endpoint: 'login' | 'register', action: () => Promise<void>): Promise<Response> {
  const [response] = await Promise.all([
    page.waitForResponse((r) => r.request().method() === 'POST' && r.url().endsWith(`/api/v1/auth/${endpoint}`)),
    action()
  ])
  return response
}

/** Confere o status e, se falhar, mostra o corpo da resposta (ajuda a distinguir 429 do rate limit de um 500). */
async function expectStatus(response: Response, status: number) {
  expect(response.status(), `corpo da resposta: ${await response.text()}`).toBe(status)
}

async function fillLogin(page: Page, email: string, password: string) {
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Senha', { exact: true }).fill(password)
}

async function fillRegister(page: Page, name: string, email: string, password: string) {
  await page.getByLabel('Nome').fill(name)
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Senha', { exact: true }).fill(password)
}

test.describe('Registro', () => {
  test('com credenciais validas cria a conta e leva para /perfil', async ({ page }) => {
    const email = uniqueEmail()
    await gotoHydrated(page, '/registro')
    await fillRegister(page, NEW_USER.name, email, NEW_USER.password)

    const response = await postTo(page, 'register', () => page.getByRole('button', { name: 'Criar conta' }).click())
    await expectStatus(response, 201)

    await expect(page).toHaveURL('/perfil')
    await expect(page.getByRole('heading', { level: 1, name: 'Meu perfil' })).toBeVisible()
    // Ja entra logada: o token foi guardado e o menu da conta mostra o nome
    expect(await readToken(page, AUTH_TOKEN_KEY)).toBeTruthy()
    await expect(page.getByRole('button', { name: `Menu da conta de ${NEW_USER.name}` })).toBeVisible()
  })

  test('com email ja cadastrado mostra o erro 409 e continua em /registro', async ({ page }) => {
    await gotoHydrated(page, '/registro')
    await fillRegister(page, NEW_USER.name, SEED_USER.email, NEW_USER.password)

    const response = await postTo(page, 'register', () => page.getByRole('button', { name: 'Criar conta' }).click())
    await expectStatus(response, 409)

    await expect(page.getByText('Este email já está cadastrado. Entre na sua conta ou use outro email.')).toBeVisible()
    await expect(page.getByLabel('Email')).toBeFocused()
    await expect(page).toHaveURL('/registro')
    expect(await readToken(page, AUTH_TOKEN_KEY)).toBeNull()
  })
})

test.describe('Login', () => {
  test('com credenciais validas volta para a pagina indicada em ?redirect', async ({ page }) => {
    await gotoHydrated(page, '/login?redirect=/calculadora-de-imc')
    await fillLogin(page, SEED_USER.email, SEED_USER.password)

    const response = await postTo(page, 'login', () => page.getByRole('button', { name: 'Entrar' }).click())
    await expectStatus(response, 200)

    await expect(page).toHaveURL('/calculadora-de-imc')
    expect(await readToken(page, AUTH_TOKEN_KEY)).toBeTruthy()
    await expect(page.getByRole('button', { name: `Menu da conta de ${SEED_USER.name}` })).toBeVisible()
  })

  test('vindo de uma pagina privada, volta para ela depois de entrar', async ({ page }) => {
    // Visitante abre /perfil: o guarda de rota o leva ao login guardando de onde ele veio
    await page.goto('/perfil')
    await expect(page).toHaveURL('/login?redirect=/perfil')
    await waitForHydration(page)
    await fillLogin(page, SEED_USER.email, SEED_USER.password)

    const response = await postTo(page, 'login', () => page.getByRole('button', { name: 'Entrar' }).click())
    await expectStatus(response, 200)

    await expect(page).toHaveURL('/perfil')
    await expect(page.getByRole('heading', { level: 1, name: 'Meu perfil' })).toBeVisible()
  })

  test('com senha errada mostra o erro 401 e nao entra', async ({ page }) => {
    await gotoHydrated(page, '/login')
    await fillLogin(page, SEED_USER.email, 'SenhaErrada999')

    const response = await postTo(page, 'login', () => page.getByRole('button', { name: 'Entrar' }).click())
    await expectStatus(response, 401)

    await expect(page.getByRole('alert')).toHaveText('Email ou senha incorretos. Confira os dados e tente novamente.')
    await expect(page).toHaveURL('/login')
    // A senha digitada e apagada e o foco volta para ela
    await expect(page.getByLabel('Senha', { exact: true })).toHaveValue('')
    await expect(page.getByLabel('Senha', { exact: true })).toBeFocused()
    expect(await readToken(page, AUTH_TOKEN_KEY)).toBeNull()
  })
})

test.describe('Logout', () => {
  test('remove o token e leva para a homepage', async ({ page }) => {
    await gotoHydrated(page, '/login')
    await fillLogin(page, SEED_USER.email, SEED_USER.password)
    await postTo(page, 'login', () => page.getByRole('button', { name: 'Entrar' }).click())
    await expect(page).toHaveURL('/perfil')
    expect(await readToken(page, AUTH_TOKEN_KEY)).toBeTruthy()

    await page.getByRole('button', { name: `Menu da conta de ${SEED_USER.name}` }).click()
    await page.getByRole('button', { name: 'Sair' }).click()

    await expect(page).toHaveURL('/')
    expect(await readToken(page, AUTH_TOKEN_KEY)).toBeNull()
    // O cabecalho volta ao estado de visitante
    await expect(page.getByRole('link', { name: 'Entrar' })).toBeVisible()
    await expect(page.getByRole('button', { name: /Menu da conta/ })).toHaveCount(0)

    // A sessao nao volta sozinha: recarregar continua como visitante e /perfil pede login de novo
    await page.reload()
    expect(await readToken(page, AUTH_TOKEN_KEY)).toBeNull()
    await page.goto('/perfil')
    await expect(page).toHaveURL('/login?redirect=/perfil')
  })
})
