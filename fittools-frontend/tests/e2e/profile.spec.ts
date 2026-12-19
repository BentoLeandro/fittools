import type { APIRequestContext, Page, Request } from '@playwright/test'
import { expect, gotoHydrated, readToken, test, waitForHydration } from './support/fixtures'
import { signInAs, signTestToken, storeToken } from './support/session'
import { AUTH_TOKEN_KEY, PROFILE_FORM_USERS, TEST_API_URL, type ProfileFormUser } from './support/test-env'

// Gerenciamento do perfil de saude em /perfil (Task 10.4, Requisitos 13.10 e 8.4).
//
// Como a pagina funciona (pages/perfil.vue, utils/profile-form.ts):
//  - seis campos, todos opcionais: peso, altura, idade (texto, com virgula ou ponto), sexo (opcoes),
//    nivel de atividade e objetivo (listas);
//  - "Salvar Perfil" valida no navegador (mensagens de utils/field-validation.ts) e so entao envia
//    PUT /users/me/profile, que SUBSTITUI o perfil inteiro: os seis campos vao sempre e campo vazio
//    vai como null;
//  - o sucesso aparece como aviso (toast) "Perfil atualizado com sucesso!" e falhas do servidor como
//    um alerta acima do botao.
//
// A conta de cada teste e o perfil dela ficam no banco de teste (criados no setup) e a sessao entra
// por um token assinado (support/session.ts), para nao gastar o rate limit de login. Cada teste que
// salva usa a PROPRIA conta (os testes rodam em paralelo). Os valores esperados sao escritos a mao;
// a persistencia e conferida de duas formas independentes da tela: recarregando a pagina e lendo
// GET /users/me direto no backend de teste.

// ---------------------------------------------------------------------------------------------
// Ajudantes
// ---------------------------------------------------------------------------------------------

/** Campo numerico pelo rotulo visivel ("Peso" acha "Peso (kg) (opcional)"). */
const numberField = (page: Page, label: string) => page.getByRole('textbox', { name: new RegExp(`^${label}`) })
const activitySelect = (page: Page) => page.getByRole('combobox', { name: /^Nível de atividade/ })
const goalSelect = (page: Page) => page.getByRole('combobox', { name: /^Objetivo/ })
const sexGroup = (page: Page) => page.getByRole('group', { name: /^Sexo biológico/ })
const saveButton = (page: Page) => page.getByRole('button', { name: 'Salvar Perfil' })

/** Aviso (toast) de sucesso: item "status" da regiao de notificacoes. */
const successToast = (page: Page) =>
  page.getByRole('region', { name: 'Notificações' }).getByRole('status').filter({ hasText: 'Perfil atualizado com sucesso!' })

/** Alerta do formulario (acima do botao), pelo texto. */
const formAlert = (page: Page, text: string | RegExp) => page.getByRole('alert').filter({ hasText: text })

const SAVE_PATH = '/api/v1/users/me/profile'
const isSave = (request: Request) => request.method() === 'PUT' && request.url().endsWith(SAVE_PATH)

/** Escolhe uma das opcoes de sexo clicando no rotulo (o input do radio e invisivel). */
const chooseSex = (page: Page, label: 'Masculino' | 'Feminino') => sexGroup(page).getByText(label, { exact: true }).click()

/** Abre /perfil ja logado como `user` e espera o formulario carregado (o perfil chega pela API). */
async function openProfile(page: Page, user: ProfileFormUser) {
  await signInAs(page.context(), user)
  const me = page.waitForResponse((r) => r.request().method() === 'GET' && r.url().endsWith('/api/v1/users/me'))
  await gotoHydrated(page, '/perfil')
  const response = await me
  expect(response.status(), `corpo da resposta: ${await response.text()}`).toBe(200)
  await expect(page.getByRole('heading', { name: 'Perfil de saúde' })).toBeVisible({ timeout: 20_000 })
}

/** Recarrega a pagina (a sessao continua no localStorage) e espera o formulario de novo. */
async function reloadProfile(page: Page) {
  await page.reload()
  await waitForHydration(page)
  // Folga maior que a padrao: o servidor de desenvolvimento pode recompilar a pagina ao recarregar
  await expect(page.getByRole('heading', { name: 'Perfil de saúde' })).toBeVisible({ timeout: 20_000 })
}

/**
 * Tenta salvar com valores invalidos. Tira o foco do campo ANTES de clicar: ao perder o foco, o erro
 * do campo aparece e empurra o botao para baixo. Se isso acontecesse no meio do clique (entre apertar
 * e soltar o mouse), o clique cairia fora do botao e o formulario nao seria enviado.
 */
async function trySave(page: Page) {
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
  await saveButton(page).click()
}

/** Clica em "Salvar Perfil" e devolve a resposta do PUT, ja conferida como 200. */
async function save(page: Page) {
  const [response] = await Promise.all([page.waitForResponse((r) => isSave(r.request())), saveButton(page).click()])
  expect(response.status(), `corpo da resposta: ${await response.text()}`).toBe(200)
  return response
}

/** Envios do perfil feitos pela pagina (para provar que NADA foi enviado). */
function trackSaves(page: Page): Request[] {
  const saves: Request[] = []
  page.on('request', (request) => {
    if (isSave(request)) saves.push(request)
  })
  return saves
}

/** Perfil guardado no banco de teste, lido direto no backend (sem passar pela tela). */
async function storedProfile(request: APIRequestContext, user: ProfileFormUser) {
  const response = await request.get(`${TEST_API_URL}/api/v1/users/me`, {
    headers: { Authorization: `Bearer ${signTestToken(user)}` }
  })
  expect(response.status()).toBe(200)
  return ((await response.json()) as { health_profile: Record<string, unknown> | null }).health_profile
}

// ---------------------------------------------------------------------------------------------
// Criar o perfil
// ---------------------------------------------------------------------------------------------

test.describe('Perfil de saude: criar', () => {
  test('conta sem perfil abre o formulario vazio, salva os seis campos e mostra o aviso de sucesso', async ({ page, request }) => {
    const user = PROFILE_FORM_USERS.create
    expect(await storedProfile(request, user)).toBeNull()
    await openProfile(page, user)

    // Dados da conta e formulario sem nada preenchido
    // (o nome tambem aparece no menu da conta, por isso a busca fica na secao "Conta")
    const account = page.getByRole('region', { name: 'Conta' })
    await expect(account.getByText(user.name, { exact: true })).toBeVisible()
    await expect(account.getByText(user.email, { exact: true })).toBeVisible()
    await expect(page.getByText(/Última atualização/)).toHaveCount(0)
    await expect(numberField(page, 'Peso')).toHaveValue('')
    await expect(numberField(page, 'Altura')).toHaveValue('')
    await expect(numberField(page, 'Idade')).toHaveValue('')
    await expect(page.getByRole('radio', { name: 'Masculino' })).not.toBeChecked()
    await expect(page.getByRole('radio', { name: 'Feminino' })).not.toBeChecked()
    await expect(activitySelect(page)).toHaveValue('')
    await expect(goalSelect(page)).toHaveValue('')
    await expect(successToast(page)).toHaveCount(0)

    // Peso com virgula decimal, como o brasileiro digita
    await numberField(page, 'Peso').fill('72,5')
    await numberField(page, 'Altura').fill('168')
    await numberField(page, 'Idade').fill('29')
    await chooseSex(page, 'Feminino')
    await activitySelect(page).selectOption({ label: 'Leve — 1 a 3 treinos por semana' })
    await goalSelect(page).selectOption({ label: 'Manter o peso' })

    const response = await save(page)

    // O PUT leva os seis campos (peso 72,5 vira o numero 72.5)
    expect(response.request().postDataJSON()).toEqual({
      weight_kg: 72.5,
      height_cm: 168,
      age: 29,
      sex: 'female',
      activity_level: 'lightly_active',
      fitness_goal: 'maintenance'
    })
    await expect(successToast(page)).toBeVisible()
    await expect(formAlert(page, /Corrija|servidor|conectar/)).toHaveCount(0)
    // A pagina passa a mostrar a data da ultima atualizacao (so existe depois de ter perfil)
    await expect(page.getByText(/Última atualização em \d{2}\/\d{2}\/\d{4}\./)).toBeVisible()

    // Persistiu: no banco (via API)...
    expect(await storedProfile(request, user)).toMatchObject({
      weight_kg: 72.5,
      height_cm: 168,
      age: 29,
      sex: 'female',
      activity_level: 'lightly_active',
      fitness_goal: 'maintenance'
    })
    // ... e na tela depois de recarregar
    await reloadProfile(page)
    await expect(numberField(page, 'Peso')).toHaveValue('72,5')
    await expect(numberField(page, 'Altura')).toHaveValue('168')
    await expect(numberField(page, 'Idade')).toHaveValue('29')
    await expect(page.getByRole('radio', { name: 'Feminino' })).toBeChecked()
    await expect(page.getByRole('radio', { name: 'Masculino' })).not.toBeChecked()
    await expect(activitySelect(page)).toHaveValue('lightly_active')
    await expect(goalSelect(page)).toHaveValue('maintenance')
    await expect(page.getByText(/Última atualização em \d{2}\/\d{2}\/\d{4}\./)).toBeVisible()
  })

  test('os valores minimo e maximo aceitos (30 a 300 kg, 120 a 230 cm, 14 a 100 anos) sao salvos', async ({ page, request }) => {
    const user = PROFILE_FORM_USERS.bounds
    await openProfile(page, user)

    // Maximos
    await numberField(page, 'Peso').fill('300')
    await numberField(page, 'Altura').fill('230')
    await numberField(page, 'Idade').fill('100')
    const first = await save(page)
    expect(first.request().postDataJSON()).toMatchObject({ weight_kg: 300, height_cm: 230, age: 100 })
    await expect(successToast(page)).toBeVisible()
    expect(await storedProfile(request, user)).toMatchObject({ weight_kg: 300, height_cm: 230, age: 100 })

    // Minimos, com a pagina recarregada
    await reloadProfile(page)
    await expect(numberField(page, 'Peso')).toHaveValue('300')
    await numberField(page, 'Peso').fill('30')
    await numberField(page, 'Altura').fill('120')
    await numberField(page, 'Idade').fill('14')
    const second = await save(page)
    expect(second.request().postDataJSON()).toMatchObject({ weight_kg: 30, height_cm: 120, age: 14 })
    expect(await storedProfile(request, user)).toMatchObject({ weight_kg: 30, height_cm: 120, age: 14 })
    await reloadProfile(page)
    await expect(numberField(page, 'Peso')).toHaveValue('30')
    await expect(numberField(page, 'Altura')).toHaveValue('120')
    await expect(numberField(page, 'Idade')).toHaveValue('14')
  })
})

// ---------------------------------------------------------------------------------------------
// Atualizar o perfil
// ---------------------------------------------------------------------------------------------

test.describe('Perfil de saude: atualizar', () => {
  test('altera alguns campos, salva e os alterados persistem enquanto os outros continuam', async ({ page, request }) => {
    const user = PROFILE_FORM_USERS.update
    await openProfile(page, user)

    // Perfil de partida (do banco): 80 kg, 180 cm, 30 anos, masculino, moderado, ganhar massa
    await expect(numberField(page, 'Peso')).toHaveValue('80')
    await expect(numberField(page, 'Altura')).toHaveValue('180')
    await expect(numberField(page, 'Idade')).toHaveValue('30')
    await expect(page.getByRole('radio', { name: 'Masculino' })).toBeChecked()
    await expect(activitySelect(page)).toHaveValue('moderately_active')
    await expect(goalSelect(page)).toHaveValue('muscle_gain')
    await expect(page.getByText(/Última atualização em \d{2}\/\d{2}\/\d{4}\./)).toBeVisible()

    // Muda peso, idade, atividade e objetivo; altura e sexo ficam como estao
    await numberField(page, 'Peso').fill('78,5')
    await numberField(page, 'Idade').fill('31')
    await activitySelect(page).selectOption({ label: 'Sedentário — pouco ou nenhum exercício' })
    await goalSelect(page).selectOption({ label: 'Perder peso' })

    const response = await save(page)

    // PUT substitui o perfil inteiro: os campos que nao mudaram vao junto, com o valor antigo
    expect(response.request().postDataJSON()).toEqual({
      weight_kg: 78.5,
      height_cm: 180,
      age: 31,
      sex: 'male',
      activity_level: 'sedentary',
      fitness_goal: 'weight_loss'
    })
    await expect(successToast(page)).toBeVisible()

    const expected = {
      weight_kg: 78.5,
      height_cm: 180,
      age: 31,
      sex: 'male',
      activity_level: 'sedentary',
      fitness_goal: 'weight_loss'
    }
    expect(await storedProfile(request, user)).toMatchObject(expected)

    await reloadProfile(page)
    await expect(numberField(page, 'Peso')).toHaveValue('78,5')
    await expect(numberField(page, 'Altura')).toHaveValue('180')
    await expect(numberField(page, 'Idade')).toHaveValue('31')
    await expect(page.getByRole('radio', { name: 'Masculino' })).toBeChecked()
    await expect(activitySelect(page)).toHaveValue('sedentary')
    await expect(goalSelect(page)).toHaveValue('weight_loss')
  })

  test('esvaziar peso e idade apaga esses dados (null) e mantem os outros', async ({ page, request }) => {
    const user = PROFILE_FORM_USERS.clear
    await openProfile(page, user)

    // Partida: 65,5 kg, 165 cm, 28 anos, feminino, intenso, perder peso
    await expect(numberField(page, 'Peso')).toHaveValue('65,5')
    await expect(numberField(page, 'Idade')).toHaveValue('28')

    // Campos de numero opcionais podem ficar vazios (as listas e o sexo nao tem opcao "vazio")
    await numberField(page, 'Peso').fill('')
    await numberField(page, 'Idade').fill('')

    const response = await save(page)

    expect(response.request().postDataJSON()).toEqual({
      weight_kg: null,
      height_cm: 165,
      age: null,
      sex: 'female',
      activity_level: 'very_active',
      fitness_goal: 'weight_loss'
    })
    await expect(successToast(page)).toBeVisible()
    expect(await storedProfile(request, user)).toMatchObject({
      weight_kg: null,
      height_cm: 165,
      age: null,
      sex: 'female',
      activity_level: 'very_active',
      fitness_goal: 'weight_loss'
    })

    await reloadProfile(page)
    await expect(numberField(page, 'Peso')).toHaveValue('')
    await expect(numberField(page, 'Idade')).toHaveValue('')
    await expect(numberField(page, 'Altura')).toHaveValue('165')
    await expect(page.getByRole('radio', { name: 'Feminino' })).toBeChecked()
    await expect(activitySelect(page)).toHaveValue('very_active')
    await expect(goalSelect(page)).toHaveValue('weight_loss')
  })
})

// ---------------------------------------------------------------------------------------------
// Validacao
// ---------------------------------------------------------------------------------------------

test.describe('Perfil de saude: validacao', () => {
  const INVALID_ORIGINAL = {
    weight_kg: 65,
    height_cm: 165,
    age: 28,
    sex: 'female',
    activity_level: 'lightly_active',
    fitness_goal: 'maintenance'
  }

  test('valores invalidos mostram um erro por campo, o foco vai ao primeiro e nada e enviado nem salvo', async ({ page, request }) => {
    const user = PROFILE_FORM_USERS.invalid
    await openProfile(page, user)
    const saves = trackSaves(page)

    // Texto no lugar de numero, altura acima de 230 cm, idade abaixo de 14 anos
    await numberField(page, 'Peso').fill('abc')
    await numberField(page, 'Altura').fill('250')
    await numberField(page, 'Idade').fill('13')
    await trySave(page)

    await expect(page.getByText('Digite apenas números, usando vírgula ou ponto para decimais.', { exact: true })).toBeVisible()
    await expect(page.getByText('Altura deve estar entre 120 e 230 cm.', { exact: true })).toBeVisible()
    await expect(page.getByText('Idade deve estar entre 14 e 100 anos.', { exact: true })).toBeVisible()
    await expect(formAlert(page, 'Corrija')).toHaveText('Corrija 3 campos para salvar.')
    await expect(numberField(page, 'Peso')).toHaveAttribute('aria-invalid', 'true')
    await expect(numberField(page, 'Altura')).toHaveAttribute('aria-invalid', 'true')
    await expect(numberField(page, 'Idade')).toHaveAttribute('aria-invalid', 'true')
    await expect(numberField(page, 'Peso')).toBeFocused()
    await expect(successToast(page)).toHaveCount(0)

    // Corrigindo um campo, so o erro dele some (o aviso conta os que faltam)
    await numberField(page, 'Peso').fill('66')
    await expect(page.getByText('Digite apenas números, usando vírgula ou ponto para decimais.', { exact: true })).toHaveCount(0)
    await expect(numberField(page, 'Peso')).not.toHaveAttribute('aria-invalid', 'true')
    await expect(formAlert(page, 'Corrija')).toHaveText('Corrija 2 campos para salvar.')

    // Nada foi enviado ao servidor e o perfil guardado e o de antes (no banco e na tela)
    expect(saves).toHaveLength(0)
    expect(await storedProfile(request, user)).toMatchObject(INVALID_ORIGINAL)
    await reloadProfile(page)
    await expect(numberField(page, 'Peso')).toHaveValue('65')
    await expect(numberField(page, 'Altura')).toHaveValue('165')
    await expect(numberField(page, 'Idade')).toHaveValue('28')
  })

  // [campo, [valor digitado, mensagem esperada]]. As faixas sao as do backend: peso 30 a 300 kg, altura
  // 120 a 230 cm, idade 14 a 100 anos (inteira); peso e altura com no maximo 2 casas decimais.
  const INVALID_VALUES: Array<[string, Array<[string, string]>]> = [
    [
      'Peso',
      [
        ['29,99', 'Peso deve estar entre 30 e 300 kg.'],
        ['300,01', 'Peso deve estar entre 30 e 300 kg.'],
        ['70,555', 'Use no máximo 2 casas decimais.'],
        ['1e2', 'Digite apenas números, usando vírgula ou ponto para decimais.']
      ]
    ],
    [
      'Altura',
      [
        ['119', 'Altura deve estar entre 120 e 230 cm.'],
        ['230,5', 'Altura deve estar entre 120 e 230 cm.'],
        ['1,75m', 'Digite apenas números, usando vírgula ou ponto para decimais.']
      ]
    ],
    [
      'Idade',
      [
        ['13', 'Idade deve estar entre 14 e 100 anos.'],
        ['101', 'Idade deve estar entre 14 e 100 anos.'],
        ['30,5', 'Use um número inteiro, sem casas decimais.'],
        ['-5', 'Idade deve estar entre 14 e 100 anos.']
      ]
    ]
  ]

  for (const [label, cases] of INVALID_VALUES) {
    test(`${label}: cada valor fora das regras mostra a mensagem certa e nao salva`, async ({ page, request }) => {
      const user = PROFILE_FORM_USERS.invalid
      await openProfile(page, user)
      const saves = trackSaves(page)

      for (const [value, message] of cases) {
        await numberField(page, label).fill(value)
        await trySave(page)
        await expect(page.getByText(message, { exact: true }), `"${value}" em ${label}`).toBeVisible()
        await expect(formAlert(page, 'Corrija')).toHaveText('Corrija 1 campo para salvar.')
        await expect(numberField(page, label)).toHaveAttribute('aria-invalid', 'true')
        await expect(numberField(page, label)).toBeFocused()
      }

      expect(saves).toHaveLength(0)
      await expect(successToast(page)).toHaveCount(0)
      expect(await storedProfile(request, user)).toMatchObject(INVALID_ORIGINAL)
    })
  }
})

// ---------------------------------------------------------------------------------------------
// Falha ao salvar
// ---------------------------------------------------------------------------------------------

test.describe('Perfil de saude: falha ao salvar', () => {
  test('erro do servidor mostra o alerta, mantem o que foi digitado e permite tentar de novo', async ({ page, request }) => {
    const user = PROFILE_FORM_USERS.serverError
    await openProfile(page, user)

    // Unico ponto simulado: a resposta do PUT. Todo o resto (pagina, login, GET) e real.
    await page.route(`**${SAVE_PATH}`, (route) =>
      route.request().method() === 'PUT'
        ? route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: 'InternalServerError', message: 'falha interna' }) })
        : route.fallback()
    )

    await numberField(page, 'Peso').fill('91')
    await saveButton(page).click()

    // Mensagem em portugues (nunca o texto tecnico do servidor), formulario intacto e botao liberado
    const alert = formAlert(page, 'Algo deu errado no servidor. Tente novamente em instantes.')
    await expect(alert).toBeVisible()
    await expect(page.getByText('falha interna')).toHaveCount(0)
    await expect(numberField(page, 'Peso')).toHaveValue('91')
    await expect(numberField(page, 'Altura')).toHaveValue('185')
    await expect(saveButton(page)).toBeEnabled()
    await expect(successToast(page)).toHaveCount(0)
    expect(await storedProfile(request, user)).toMatchObject({ weight_kg: 90 })

    // Mexer em um campo limpa o aviso de erro do servidor
    await numberField(page, 'Peso').fill('92')
    await expect(alert).toHaveCount(0)

    // Servidor de volta: o mesmo formulario salva normalmente
    await page.unroute(`**${SAVE_PATH}`)
    const response = await save(page)
    expect(response.request().postDataJSON()).toMatchObject({ weight_kg: 92, height_cm: 185, age: 40 })
    await expect(successToast(page)).toBeVisible()
    expect(await storedProfile(request, user)).toMatchObject({ weight_kg: 92, height_cm: 185, age: 40 })
  })

  test('sem conexao com a API mostra o aviso de conexao e mantem o formulario', async ({ page }) => {
    await openProfile(page, PROFILE_FORM_USERS.serverError)

    await page.route(`**${SAVE_PATH}`, (route) =>
      route.request().method() === 'PUT' ? route.abort('failed') : route.fallback()
    )
    await numberField(page, 'Altura').fill('186')
    await saveButton(page).click()

    await expect(formAlert(page, 'Não foi possível conectar. Verifique sua conexão com a internet.')).toBeVisible()
    await expect(numberField(page, 'Altura')).toHaveValue('186')
    await expect(saveButton(page)).toBeEnabled()
    await expect(successToast(page)).toHaveCount(0)
  })
})

// ---------------------------------------------------------------------------------------------
// Acesso (middleware auth)
// ---------------------------------------------------------------------------------------------

test.describe('Perfil de saude: acesso', () => {
  test('visitante sem login que abre /perfil vai para /login guardando de onde veio', async ({ page }) => {
    const apiCalls: string[] = []
    page.on('request', (request) => {
      if (request.url().includes('/api/v1/')) apiCalls.push(`${request.method()} ${request.url()}`)
    })
    // Registra todo aviso (toast) que aparecer, mesmo que suma antes de a checagem rodar (duram 5 s)
    await page.addInitScript(() => {
      const seen: string[] = []
      ;(window as unknown as { __seenToasts: string[] }).__seenToasts = seen
      new MutationObserver(() => {
        for (const el of document.querySelectorAll('[aria-label="Notificações"] [role="status"], [aria-label="Notificações"] [role="alert"]')) {
          const text = el.textContent?.trim()
          if (text && !seen.includes(text)) seen.push(text)
        }
      }).observe(document, { childList: true, subtree: true })
    })
    await page.goto('/perfil')

    await expect(page).toHaveURL('/login?redirect=/perfil')
    expect(await readToken(page, AUTH_TOKEN_KEY)).toBeNull()
    // O guarda de rota barra a pagina antes de ela existir: nem busca o perfil na API nem avisa
    // "sessao expirada" (quem nunca entrou nao tem sessao para expirar)
    await waitForHydration(page)
    expect(apiCalls).toEqual([])
    expect(await page.evaluate(() => (window as unknown as { __seenToasts: string[] }).__seenToasts)).toEqual([])
    // Nada do perfil aparece para quem nao entrou
    await expect(page.getByRole('heading', { name: 'Perfil de saúde' })).toHaveCount(0)
    await expect(page.getByRole('heading', { name: 'Meu perfil' })).toHaveCount(0)
  })

  test('token vencido: a API recusa (401), a sessao e encerrada e a pessoa volta ao login com aviso', async ({ page }) => {
    // Assinatura valida, prazo vencido ha 1 hora
    await signInAs(page.context(), PROFILE_FORM_USERS.invalid, -60 * 60)
    await page.goto('/perfil')

    await expect(page).toHaveURL('/login?redirect=/perfil')
    await expect(page.getByRole('region', { name: 'Notificações' }).getByRole('status').filter({ hasText: 'Sua sessão expirou. Entre novamente.' })).toBeVisible()
    // O token recusado foi removido (a navegacao ao login e interna, sem recarregar a pagina)
    expect(await readToken(page, AUTH_TOKEN_KEY)).toBeNull()
    await expect(page.getByRole('heading', { name: 'Perfil de saúde' })).toHaveCount(0)
  })

  test('token que nem e um JWT: a API recusa (401) e a pessoa volta ao login', async ({ page }) => {
    await storeToken(page.context(), 'isto-nao-e-um-token')
    await page.goto('/perfil')

    await expect(page).toHaveURL('/login?redirect=/perfil')
    await expect(page.getByRole('region', { name: 'Notificações' }).getByRole('status').filter({ hasText: 'Sua sessão expirou. Entre novamente.' })).toBeVisible()
    expect(await readToken(page, AUTH_TOKEN_KEY)).toBeNull()
  })
})
