import type { Locator, Page } from '@playwright/test'
import { expect, gotoHydrated, test } from './support/fixtures'
import { signInAs } from './support/session'
import { PROFILE_USER, PROFILE_USER_MINOR, type ProfileUser } from './support/test-env'

// Jornadas das calculadoras de IMC, Calorias e 1RM no navegador (Task 10.3, Requisitos 13.4 e 13.10).
//
// Os valores esperados sao calculos feitos a mao (comentados em cada caso), nunca a saida das
// funcoes do proprio site. Os textos de erro sao os da validacao real (utils/field-validation.ts).
// Usuario anonimo nao precisa de backend: a conta e o perfil dos testes autenticados ficam no banco
// de teste (criados no setup) e a sessao entra por um token assinado (support/session.ts), para nao
// gastar as tentativas de login do rate limit.

// ---------------------------------------------------------------------------------------------
// Ajudantes
// ---------------------------------------------------------------------------------------------

/** Campo numerico pelo rotulo visivel ("Peso" acha o campo "Peso (kg)"). */
const numberField = (page: Page, label: string) => page.getByRole('textbox', { name: new RegExp(`^${label}`) })

const submitButton = (page: Page, name: string) => page.getByRole('button', { name })

/** Regiao do resultado (recebe o foco ao aparecer e tem o nome "Resultado: ..."). */
const resultRegion = (page: Page) => page.getByRole('region', { name: /^Resultado:/ })

/** Aviso de "Corrija N campos para calcular." (so o do formulario, nao outros alertas da pagina). */
const formAlert = (page: Page) => page.getByRole('alert').filter({ hasText: 'Corrija' })

/** Aviso de pre-preenchimento com os dados do perfil. */
const autofillNotice = (page: Page) => page.getByRole('status').filter({ hasText: 'dados do seu perfil' })

/** Cartao do resultado pelo titulo (ex.: "Faixa de peso saudavel"). */
const resultCard = (result: Locator, title: string) => result.getByRole('listitem').filter({ hasText: title })

/** Linha de uma tabela do resultado, pelo texto da primeira celula. */
const tableRow = (result: Locator, firstCell: string) => result.getByRole('row').filter({ hasText: firstCell })

/**
 * Abre a pagina ja logado como `user` e espera o frontend restaurar a sessao (GET /users/me = 200).
 * Se o token fosse recusado, os campos ficariam vazios e o teste falharia sem explicar o motivo.
 */
async function openAsUser(page: Page, user: ProfileUser, path: string) {
  await signInAs(page.context(), user)
  const me = page.waitForResponse((r) => r.request().method() === 'GET' && r.url().endsWith('/api/v1/users/me'))
  await gotoHydrated(page, path)
  const response = await me
  expect(response.status(), `corpo da resposta: ${await response.text()}`).toBe(200)
}

// ---------------------------------------------------------------------------------------------
// IMC
// ---------------------------------------------------------------------------------------------

test.describe('Calculadora de IMC', () => {
  test('visitante anonimo preenche peso e altura e ve o IMC com a classificacao', async ({ page }) => {
    await gotoHydrated(page, '/calculadora-de-imc')

    // Visitante: campos vazios, sem aviso de pre-preenchimento e sem resultado
    await expect(numberField(page, 'Peso')).toHaveValue('')
    await expect(numberField(page, 'Altura')).toHaveValue('')
    await expect(autofillNotice(page)).toHaveCount(0)
    await expect(resultRegion(page)).toHaveCount(0)

    await numberField(page, 'Peso').fill('80')
    await numberField(page, 'Altura').fill('180')
    await submitButton(page, 'Calcular meu IMC').click()

    // 80 / 1,80^2 = 80 / 3,24 = 24,69 -> 24,7: peso normal (18,5 a 24,9)
    // Faixa saudavel: 18,5 x 3,24 = 59,94 -> 59,9 ate 24,9 x 3,24 = 80,68 -> 80,7. Dentro da faixa: diferenca 0
    const result = resultRegion(page)
    await expect(result).toBeVisible()
    await expect(result).toHaveAccessibleName('Resultado: Seu IMC, 24,7 kg/m², Peso normal')
    await expect(result).toContainText('24,7')
    await expect(result.getByText('Peso normal', { exact: true })).toBeVisible()
    await expect(resultCard(result, 'Faixa de peso saudável')).toContainText('59,9–80,7')
    await expect(resultCard(result, 'Diferença para a faixa')).toHaveText(/^Diferença para a faixa\s*0\s*kg$/)
    await expect(result).toBeFocused()
    // Sem erros no formulario
    await expect(formAlert(page)).toHaveCount(0)
  })

  // [peso, altura, IMC mostrado, classificacao, faixa saudavel, diferenca]
  const CLASSIFICATIONS: Array<[string, string, string, string, string, string]> = [
    // 50 / 3,24 = 15,43 -> 15,4. Faixa 59,94 -> 59,9 a 80,68 -> 80,7. Faltam 59,94 - 50 = 9,94 -> 9,9
    ['50', '180', '15,4', 'Abaixo do peso', '59,9–80,7', '−9,9'],
    // 81 / 3,24 = 25,00 exato: o limite inferior do sobrepeso e inclusivo (25,0 ja e sobrepeso). Passa 81 - 80,68 = 0,32 -> 0,3
    ['81', '180', '25', 'Sobrepeso', '59,9–80,7', '+0,3'],
    // 90,5 / 1,75^2 = 90,5 / 3,0625 = 29,55 -> 29,6. Faixa 56,66 -> 56,7 a 76,26 -> 76,3. Passa 90,5 - 76,26 = 14,24 -> 14,2
    ['90,5', '175', '29,6', 'Sobrepeso', '56,7–76,3', '+14,2'],
    // 100 / 1,70^2 = 100 / 2,89 = 34,60 -> 34,6. Faixa 53,47 -> 53,5 a 71,96 -> 72,0. Passa 100 - 71,96 = 28,04 -> 28,0
    ['100', '170', '34,6', 'Obesidade grau I', '53,5–72,0', '+28,0']
  ]

  for (const [weight, height, bmi, label, range, difference] of CLASSIFICATIONS) {
    test(`${weight} kg e ${height} cm dao IMC ${bmi} (${label})`, async ({ page }) => {
      await gotoHydrated(page, '/calculadora-de-imc')
      await numberField(page, 'Peso').fill(weight)
      await numberField(page, 'Altura').fill(height)
      await submitButton(page, 'Calcular meu IMC').click()

      const result = resultRegion(page)
      await expect(result).toHaveAccessibleName(`Resultado: Seu IMC, ${bmi} kg/m², ${label}`)
      await expect(result).toContainText(bmi)
      await expect(result.getByText(label, { exact: true })).toBeVisible()
      await expect(resultCard(result, 'Faixa de peso saudável')).toContainText(range)
      await expect(resultCard(result, 'Diferença para a faixa')).toContainText(difference)
    })
  }

  test('formulario vazio mostra os erros, leva o foco ao primeiro campo e nao mostra resultado', async ({ page }) => {
    await gotoHydrated(page, '/calculadora-de-imc')
    await submitButton(page, 'Calcular meu IMC').click()

    await expect(formAlert(page)).toHaveText('Corrija 2 campos para calcular.')
    await expect(page.getByText('Preencha o campo Peso.', { exact: true })).toBeVisible()
    await expect(page.getByText('Preencha o campo Altura.', { exact: true })).toBeVisible()
    await expect(numberField(page, 'Peso')).toHaveAttribute('aria-invalid', 'true')
    await expect(numberField(page, 'Peso')).toBeFocused()
    await expect(resultRegion(page)).toHaveCount(0)
  })

  test('valores invalidos mostram a mensagem de cada campo e, corrigidos, o resultado aparece', async ({ page }) => {
    await gotoHydrated(page, '/calculadora-de-imc')

    // Texto no lugar de numero e altura acima do maximo (230 cm)
    await numberField(page, 'Peso').fill('abc')
    await numberField(page, 'Altura').fill('250')
    await submitButton(page, 'Calcular meu IMC').click()

    await expect(page.getByText('Digite apenas números, usando vírgula ou ponto para decimais.', { exact: true })).toBeVisible()
    await expect(page.getByText('Altura deve estar entre 120 e 230 cm.', { exact: true })).toBeVisible()
    await expect(formAlert(page)).toHaveText('Corrija 2 campos para calcular.')
    await expect(resultRegion(page)).toHaveCount(0)

    // Peso abaixo do minimo (30 kg)
    await numberField(page, 'Peso').fill('20')
    await expect(page.getByText('Peso deve estar entre 30 e 300 kg.', { exact: true })).toBeVisible()
    await expect(formAlert(page)).toHaveText('Corrija 2 campos para calcular.')

    // Corrigindo os dois campos os erros somem e o resultado aparece
    await numberField(page, 'Peso').fill('80')
    await numberField(page, 'Altura').fill('180')
    await expect(formAlert(page)).toHaveCount(0)
    await expect(page.getByText('Peso deve estar entre 30 e 300 kg.', { exact: true })).toHaveCount(0)
    await expect(resultRegion(page)).toHaveCount(0)
    await submitButton(page, 'Calcular meu IMC').click()
    await expect(resultRegion(page)).toHaveAccessibleName('Resultado: Seu IMC, 24,7 kg/m², Peso normal')
  })
})

// ---------------------------------------------------------------------------------------------
// Calorias
// ---------------------------------------------------------------------------------------------

test.describe('Calculadora de Calorias', () => {
  test('visitante escolhe sexo e atividade, preenche os campos e ve TMB, gasto total e metas', async ({ page }) => {
    await gotoHydrated(page, '/calculadora-de-calorias')

    // Valores iniciais da calculadora: masculino e atividade moderada. Idade, peso e altura vazios
    await expect(page.getByRole('radio', { name: 'Masculino' })).toBeChecked()
    await expect(page.getByRole('combobox', { name: /Nível de atividade/ })).toHaveValue('1.55')
    await expect(numberField(page, 'Idade')).toHaveValue('')
    await expect(autofillNotice(page)).toHaveCount(0)

    // O input do radio e invisivel (sr-only): quem clica e o rotulo, como a pessoa faz
    await page.getByRole('group', { name: /^Sexo/ }).getByText('Feminino', { exact: true }).click()
    await expect(page.getByRole('radio', { name: 'Feminino' })).toBeChecked()
    await expect(page.getByRole('radio', { name: 'Masculino' })).not.toBeChecked()
    await numberField(page, 'Idade').fill('25')
    await numberField(page, 'Peso').fill('60')
    await numberField(page, 'Altura').fill('165')
    await page.getByRole('combobox', { name: /Nível de atividade/ }).selectOption({ label: 'Sedentário — pouco ou nenhum exercício' })
    await expect(page.getByRole('combobox', { name: /Nível de atividade/ })).toHaveValue('1.2')
    await submitButton(page, 'Calcular minhas calorias').click()

    // TMB (Mifflin-St Jeor, mulher) = 10 x 60 + 6,25 x 165 - 5 x 25 - 161 = 600 + 1031,25 - 125 - 161 = 1345,25 -> 1.345
    // Gasto total = 1345,25 x 1,2 = 1614,3 -> 1.614. Perder: 1614,3 - 500 = 1114,3 -> 1.114. Ganhar: + 300 = 1914,3 -> 1.914
    const result = resultRegion(page)
    await expect(result).toHaveAccessibleName('Resultado: Gasto calórico diário estimado (TDEE), 1.614 kcal, Manutenção de peso')
    await expect(result).toContainText('1.614')
    await expect(resultCard(result, 'TMB (em repouso)')).toContainText('1.345')
    await expect(resultCard(result, 'Fator de atividade')).toContainText('×1,2')
    await expect(tableRow(result, 'Perder gordura')).toContainText('1.114 kcal')
    await expect(tableRow(result, 'Perder gordura')).toContainText('−500 kcal')
    await expect(tableRow(result, 'Manter o peso')).toContainText('1.614 kcal')
    await expect(tableRow(result, 'Ganhar massa')).toContainText('1.914 kcal')
    await expect(tableRow(result, 'Ganhar massa')).toContainText('+300 kcal')
    // 1.114 kcal fica abaixo da TMB (1.345): a observacao traz o alerta
    await expect(result.getByRole('note').filter({ hasText: 'Um déficit de 500 kcal' })).toContainText('abaixo da sua TMB')
  })

  test('homem com atividade moderada: o resultado muda com o sexo e o fator', async ({ page }) => {
    await gotoHydrated(page, '/calculadora-de-calorias')
    // Sexo e atividade ficam nos valores iniciais (masculino, moderado)
    await numberField(page, 'Idade').fill('30')
    await numberField(page, 'Peso').fill('80')
    await numberField(page, 'Altura').fill('180')
    await submitButton(page, 'Calcular minhas calorias').click()

    // TMB (homem) = 800 + 1125 - 150 + 5 = 1780. Gasto = 1780 x 1,55 = 2759. Perder 2259. Ganhar 3059
    const result = resultRegion(page)
    await expect(result).toHaveAccessibleName('Resultado: Gasto calórico diário estimado (TDEE), 2.759 kcal, Manutenção de peso')
    await expect(resultCard(result, 'TMB (em repouso)')).toContainText('1.780')
    await expect(resultCard(result, 'Fator de atividade')).toContainText('×1,55')
    await expect(tableRow(result, 'Perder gordura')).toContainText('2.259 kcal')
    await expect(tableRow(result, 'Ganhar massa')).toContainText('3.059 kcal')
    // 2.259 kcal esta acima da TMB: sem alerta
    await expect(result.getByRole('note')).not.toContainText('abaixo da sua TMB')
  })

  test('entradas invalidas mostram um erro por campo e nenhum resultado', async ({ page }) => {
    await gotoHydrated(page, '/calculadora-de-calorias')
    await numberField(page, 'Idade').fill('17')
    await numberField(page, 'Peso').fill('20')
    // Altura fica vazia
    await submitButton(page, 'Calcular minhas calorias').click()

    await expect(page.getByText('Idade deve estar entre 18 e 100 anos.', { exact: true })).toBeVisible()
    await expect(page.getByText('Peso deve estar entre 30 e 300 kg.', { exact: true })).toBeVisible()
    await expect(page.getByText('Preencha o campo Altura.', { exact: true })).toBeVisible()
    await expect(formAlert(page)).toHaveText('Corrija 3 campos para calcular.')
    await expect(numberField(page, 'Idade')).toBeFocused()
    await expect(resultRegion(page)).toHaveCount(0)

    // Idade com casa decimal tambem e recusada
    await numberField(page, 'Idade').fill('30,5')
    await expect(page.getByText('Use um número inteiro, sem casas decimais.', { exact: true })).toBeVisible()
  })

  test('usuaria autenticada tem peso, altura, idade, sexo e atividade preenchidos com o perfil', async ({ page }) => {
    await openAsUser(page, PROFILE_USER, '/calculadora-de-calorias')

    // Perfil: feminino, 29 anos, 72,5 kg, 168 cm, atividade leve (fator 1,375)
    await expect(numberField(page, 'Peso')).toHaveValue('72,5')
    await expect(numberField(page, 'Altura')).toHaveValue('168')
    await expect(numberField(page, 'Idade')).toHaveValue('29')
    await expect(page.getByRole('radio', { name: 'Feminino' })).toBeChecked()
    await expect(page.getByRole('radio', { name: 'Masculino' })).not.toBeChecked()
    await expect(page.getByRole('combobox', { name: /Nível de atividade/ })).toHaveValue('1.375')
    await expect(autofillNotice(page)).toContainText('Preenchemos alguns campos')
    await expect(autofillNotice(page).getByRole('link', { name: 'Editar perfil' })).toHaveAttribute('href', '/perfil')
    // Os campos ja chegam validos: nenhum erro antes de enviar
    await expect(formAlert(page)).toHaveCount(0)

    await submitButton(page, 'Calcular minhas calorias').click()

    // TMB = 725 + 1050 - 145 - 161 = 1469. Gasto = 1469 x 1,375 = 2019,875 -> 2.020. Perder 1519,875 -> 1.520. Ganhar 2319,875 -> 2.320
    const result = resultRegion(page)
    await expect(result).toHaveAccessibleName('Resultado: Gasto calórico diário estimado (TDEE), 2.020 kcal, Manutenção de peso')
    await expect(resultCard(result, 'TMB (em repouso)')).toContainText('1.469')
    await expect(resultCard(result, 'Fator de atividade')).toContainText('×1,375')
    await expect(tableRow(result, 'Perder gordura')).toContainText('1.520 kcal')
    await expect(tableRow(result, 'Ganhar massa')).toContainText('2.320 kcal')
  })

  test('perfil com 17 anos: a idade nao e preenchida (a calculadora exige 18+), o resto sim', async ({ page }) => {
    await openAsUser(page, PROFILE_USER_MINOR, '/calculadora-de-calorias')

    await expect(numberField(page, 'Peso')).toHaveValue('72,5')
    await expect(numberField(page, 'Altura')).toHaveValue('168')
    await expect(page.getByRole('radio', { name: 'Feminino' })).toBeChecked()
    await expect(page.getByRole('combobox', { name: /Nível de atividade/ })).toHaveValue('1.375')
    await expect(autofillNotice(page)).toBeVisible()
    // 17 anos nao passa na validacao da calculadora: o campo fica vazio, sem nascer com erro
    await expect(numberField(page, 'Idade')).toHaveValue('')
    await expect(formAlert(page)).toHaveCount(0)

    await submitButton(page, 'Calcular minhas calorias').click()
    await expect(page.getByText('Preencha o campo Idade.', { exact: true })).toBeVisible()
    await expect(formAlert(page)).toHaveText('Corrija 1 campo para calcular.')
    await expect(resultRegion(page)).toHaveCount(0)

    // Com 19 anos o cadastro fica completo. TMB = 725 + 1050 - 95 - 161 = 1519. Gasto = 1519 x 1,375 = 2088,625 -> 2.089
    await numberField(page, 'Idade').fill('19')
    await submitButton(page, 'Calcular minhas calorias').click()
    const result = resultRegion(page)
    await expect(result).toHaveAccessibleName('Resultado: Gasto calórico diário estimado (TDEE), 2.089 kcal, Manutenção de peso')
    await expect(resultCard(result, 'TMB (em repouso)')).toContainText('1.519')
  })
})

// ---------------------------------------------------------------------------------------------
// 1RM
// ---------------------------------------------------------------------------------------------

test.describe('Calculadora de 1RM', () => {
  test('visitante informa carga e repeticoes e ve o 1RM (Brzycki) com as cargas por percentual', async ({ page }) => {
    await gotoHydrated(page, '/calculadora-de-1rm')
    await expect(resultRegion(page)).toHaveCount(0)

    await numberField(page, 'Carga levantada').fill('100')
    await numberField(page, 'Repetições até a falha').fill('5')
    await submitButton(page, 'Calcular meu 1RM').click()

    // Brzycki (ate 10 reps): 100 x 36 / (37 - 5) = 3600 / 32 = 112,5 kg
    // 85% = 95,625 -> 95,6 | 75% = 84,375 -> 84,4 | 65% = 73,125 -> 73,1 | 60% = 67,5
    const result = resultRegion(page)
    await expect(result).toHaveAccessibleName('Resultado: 1RM estimado, 112,5 kg, Fórmula de Brzycki')
    await expect(result).toContainText('112,5')
    await expect(result.getByText('Fórmula de Brzycki', { exact: true })).toBeVisible()
    await expect(resultCard(result, 'Força (85%)')).toContainText('95,6kg ≈ 6 reps')
    await expect(resultCard(result, 'Hipertrofia (75%)')).toContainText('84,4kg ≈ 10 reps')
    await expect(resultCard(result, 'Resistência (65%)')).toContainText('73,1kg ≈ 15 reps')
    await expect(resultCard(result, 'Aquecimento (60%)')).toContainText('67,5kg')
    // Tabela: 100% = 112,5 | 85% = 95,6 | 75% = 84,4 | 60% = 67,5
    await expect(tableRow(result, '100%')).toContainText('112,5 kg')
    await expect(tableRow(result, '85%')).toContainText('95,6 kg')
    await expect(tableRow(result, '85%')).toContainText('~6')
    await expect(tableRow(result, '75%')).toContainText('84,4 kg')
    await expect(tableRow(result, '60%')).toContainText('67,5 kg')
    await expect(tableRow(result, '60%')).toContainText('~18')
  })

  test('acima de 10 repeticoes usa a formula de Epley', async ({ page }) => {
    await gotoHydrated(page, '/calculadora-de-1rm')
    await numberField(page, 'Carga levantada').fill('60')
    await numberField(page, 'Repetições até a falha').fill('12')
    await submitButton(page, 'Calcular meu 1RM').click()

    // Epley: 60 x (1 + 12 / 30) = 60 x 1,4 = 84 kg. 85% = 71,4 | 60% = 50,4
    const result = resultRegion(page)
    await expect(result).toHaveAccessibleName('Resultado: 1RM estimado, 84 kg, Fórmula de Epley')
    await expect(result.getByText('Fórmula de Epley', { exact: true })).toBeVisible()
    await expect(resultCard(result, 'Força (85%)')).toContainText('71,4kg')
    await expect(resultCard(result, 'Aquecimento (60%)')).toContainText('50,4kg')
  })

  test('uma repeticao devolve a propria carga', async ({ page }) => {
    await gotoHydrated(page, '/calculadora-de-1rm')
    await numberField(page, 'Carga levantada').fill('140,5')
    await numberField(page, 'Repetições até a falha').fill('1')
    await submitButton(page, 'Calcular meu 1RM').click()

    await expect(resultRegion(page)).toHaveAccessibleName('Resultado: 1RM estimado, 140,5 kg, Carga informada (1 repetição)')
  })

  test('entradas invalidas mostram a mensagem do campo e nenhum resultado', async ({ page }) => {
    await gotoHydrated(page, '/calculadora-de-1rm')
    // Carga abaixo do minimo (1 kg) e repeticoes acima do maximo (20)
    await numberField(page, 'Carga levantada').fill('0')
    await numberField(page, 'Repetições até a falha').fill('21')
    await submitButton(page, 'Calcular meu 1RM').click()

    await expect(page.getByText('Carga levantada deve estar entre 1 e 600 kg.', { exact: true })).toBeVisible()
    await expect(page.getByText('Repetições até a falha deve estar entre 1 e 20 reps.', { exact: true })).toBeVisible()
    await expect(formAlert(page)).toHaveText('Corrija 2 campos para calcular.')
    await expect(numberField(page, 'Carga levantada')).toHaveAttribute('aria-invalid', 'true')
    await expect(numberField(page, 'Carga levantada')).toBeFocused()
    await expect(resultRegion(page)).toHaveCount(0)

    // Repeticoes tem de ser inteiras
    await numberField(page, 'Repetições até a falha').fill('2,5')
    await expect(page.getByText('Use um número inteiro, sem casas decimais.', { exact: true })).toBeVisible()
    await expect(resultRegion(page)).toHaveCount(0)
  })
})

// ---------------------------------------------------------------------------------------------
// Usuario autenticado: pre-preenchimento com o perfil de saude
// ---------------------------------------------------------------------------------------------

test.describe('Pre-preenchimento com o perfil (usuario autenticado)', () => {
  test('IMC: peso e altura vem do perfil, com aviso, e o resultado usa esses valores', async ({ page }) => {
    await openAsUser(page, PROFILE_USER, '/calculadora-de-imc')

    // Perfil: 72,5 kg e 168 cm
    await expect(numberField(page, 'Peso')).toHaveValue('72,5')
    await expect(numberField(page, 'Altura')).toHaveValue('168')
    await expect(autofillNotice(page)).toContainText('Preenchemos alguns campos com os dados do seu perfil.')
    await expect(formAlert(page)).toHaveCount(0)

    await submitButton(page, 'Calcular meu IMC').click()

    // 72,5 / 1,68^2 = 72,5 / 2,8224 = 25,69 -> 25,7: sobrepeso. Faixa 52,21 -> 52,2 a 70,28 -> 70,3. Passa 72,5 - 70,28 = 2,22 -> 2,2
    const result = resultRegion(page)
    await expect(result).toHaveAccessibleName('Resultado: Seu IMC, 25,7 kg/m², Sobrepeso')
    await expect(resultCard(result, 'Faixa de peso saudável')).toContainText('52,2–70,3')
    await expect(resultCard(result, 'Diferença para a faixa')).toContainText('+2,2')
  })

  test('o que a pessoa ja digitou nao e sobrescrito quando o perfil chega depois', async ({ page }) => {
    // Segura a resposta do perfil (GET /users/me) ate a pessoa digitar o peso
    let release!: () => void
    const held = new Promise<void>((resolve) => (release = resolve))
    await page.route('**/api/v1/users/me', async (route) => {
      await held
      await route.fallback()
    })

    await signInAs(page.context(), PROFILE_USER)
    const me = page.waitForResponse((r) => r.request().method() === 'GET' && r.url().endsWith('/api/v1/users/me'))
    await gotoHydrated(page, '/calculadora-de-imc')
    await numberField(page, 'Peso').fill('90')
    release()
    expect((await me).status()).toBe(200)

    // A altura (intocada) vem do perfil; o peso digitado continua 90, e o aviso fala de um campo so
    await expect(numberField(page, 'Altura')).toHaveValue('168')
    await expect(numberField(page, 'Peso')).toHaveValue('90')
    await expect(autofillNotice(page)).toContainText('Preenchemos um campo com os dados do seu perfil.')
  })

  test('1RM nao usa o perfil: os campos continuam vazios e sem aviso', async ({ page }) => {
    await openAsUser(page, PROFILE_USER, '/calculadora-de-1rm')

    await expect(numberField(page, 'Carga levantada')).toHaveValue('')
    await expect(numberField(page, 'Repetições até a falha')).toHaveValue('')
    await expect(autofillNotice(page)).toHaveCount(0)
  })
})
