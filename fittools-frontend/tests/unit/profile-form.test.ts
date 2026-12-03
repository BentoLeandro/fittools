import { describe, expect, it, vi } from 'vitest'
import type { HealthProfile } from '../../types/api'
import { ApiError } from '../../utils/api-client'
import { validateField, validateForm, parseValues } from '../../utils/field-validation'
import {
  FITNESS_GOALS,
  PROFILE_FIELDS,
  PROFILE_FIELD_NAMES,
  describeProfileSaveError,
  profileToValues,
  submitProfile,
  valuesToInput
} from '../../utils/profile-form'
import { SESSION_EXPIRED_MESSAGE } from '../../utils/session-restore'

const field = (name: string) => PROFILE_FIELDS.find((f) => f.name === name)!

const fullProfile: HealthProfile = {
  id: 'p1',
  weight_kg: 71.5,
  height_cm: 175,
  age: 28,
  sex: 'female',
  activity_level: 'moderately_active',
  fitness_goal: 'muscle_gain',
  updated_at: '2030-01-01T00:00:00.000Z'
}

describe('PROFILE_FIELDS', () => {
  it('tem os seis campos do perfil, na ordem da tela, todos opcionais', () => {
    expect(PROFILE_FIELDS.map((f) => f.name)).toEqual([...PROFILE_FIELD_NAMES])
    expect(PROFILE_FIELDS.every((f) => f.required === false)).toBe(true)
  })

  it('as faixas são as do servidor (peso 30-300, altura 120-230, idade 14-100)', () => {
    expect(field('weight_kg')).toMatchObject({ min: 30, max: 300, maxDecimals: 2 })
    expect(field('height_cm')).toMatchObject({ min: 120, max: 230, maxDecimals: 2 })
    expect(field('age')).toMatchObject({ min: 14, max: 100, integer: true })
  })

  it('os valores das listas são exatamente os enums da API', () => {
    const values = (name: string) => (field(name) as { options: { value: string }[] }).options.map((o) => o.value)
    expect(values('sex')).toEqual(['male', 'female'])
    expect(values('activity_level')).toEqual(['sedentary', 'lightly_active', 'moderately_active', 'very_active', 'extremely_active'])
    expect(values('fitness_goal')).toEqual(['weight_loss', 'maintenance', 'muscle_gain', 'athletic_performance'])
    expect(FITNESS_GOALS).toHaveLength(4)
  })

  it('formulário vazio é válido (perfil parcial)', () => {
    expect(validateForm(PROFILE_FIELDS, profileToValues(null))).toEqual({})
  })
})

describe('validação dos campos numéricos do perfil', () => {
  it.each([
    ['weight_kg', '30', null],
    ['weight_kg', '300', null],
    ['weight_kg', '71,5', null],
    ['weight_kg', '71.55', null],
    ['weight_kg', '', null],
    ['height_cm', '120', null],
    ['height_cm', '230', null],
    ['age', '14', null],
    ['age', '100', null]
  ])('%s = %j é aceito', (name, text) => {
    expect(validateField(field(name), text)).toBeNull()
  })

  it.each([
    ['weight_kg', '29,9'],
    ['weight_kg', '300,1'],
    ['height_cm', '119'],
    ['height_cm', '231'],
    ['age', '13'],
    ['age', '101'],
    ['age', '28,5'],
    ['weight_kg', 'abc'],
    ['weight_kg', '1e2']
  ])('%s = %j é recusado', (name, text) => {
    expect(validateField(field(name), text)).toBeTruthy()
  })

  it('peso e altura aceitam no máximo 2 casas decimais, como o servidor', () => {
    expect(validateField(field('weight_kg'), '71,555')).toBe('Use no máximo 2 casas decimais.')
    expect(validateField(field('height_cm'), '175.123')).toBe('Use no máximo 2 casas decimais.')
    expect(validateField(field('weight_kg'), '71,55')).toBeNull()
  })
})

describe('profileToValues', () => {
  it('sem perfil, tudo vazio', () => {
    expect(profileToValues(null)).toEqual({ weight_kg: '', height_cm: '', age: '', sex: '', activity_level: '', fitness_goal: '' })
    expect(profileToValues(undefined)).toEqual(profileToValues(null))
  })

  it('perfil completo vira texto, com vírgula decimal', () => {
    expect(profileToValues(fullProfile)).toEqual({
      weight_kg: '71,5',
      height_cm: '175',
      age: '28',
      sex: 'female',
      activity_level: 'moderately_active',
      fitness_goal: 'muscle_gain'
    })
  })

  it('perfil parcial deixa em branco o que não tem', () => {
    expect(profileToValues({ ...fullProfile, weight_kg: null, sex: null, fitness_goal: null })).toMatchObject({
      weight_kg: '',
      sex: '',
      fitness_goal: '',
      height_cm: '175'
    })
  })

  it('o que o formulário mostra volta igual ao salvar (ida e volta)', () => {
    const values = profileToValues(fullProfile)
    const input = valuesToInput(parseValues(PROFILE_FIELDS, values))
    expect(input).toEqual({
      weight_kg: 71.5,
      height_cm: 175,
      age: 28,
      sex: 'female',
      activity_level: 'moderately_active',
      fitness_goal: 'muscle_gain'
    })
  })
})

describe('valuesToInput', () => {
  it('manda SEMPRE os seis campos (o PUT substitui o perfil inteiro)', () => {
    expect(Object.keys(valuesToInput({})).sort()).toEqual([...PROFILE_FIELD_NAMES].sort())
  })

  it('campo vazio vai como null (apagar o dado), nunca omitido', () => {
    expect(valuesToInput({ weight_kg: undefined, age: 30 })).toEqual({
      weight_kg: null,
      height_cm: null,
      age: 30,
      sex: null,
      activity_level: null,
      fitness_goal: null
    })
  })

  it('número digitado com vírgula chega como número', () => {
    const parsed = parseValues(PROFILE_FIELDS, { ...profileToValues(null), weight_kg: ' 71,5 ', height_cm: '175.25' })
    expect(valuesToInput(parsed)).toMatchObject({ weight_kg: 71.5, height_cm: 175.25 })
  })

  it('valores fora das listas ou de tipo errado viram null (nunca vão ao servidor)', () => {
    expect(
      valuesToInput({ sex: 'outro', activity_level: '1.55', fitness_goal: 'x', weight_kg: NaN, age: '30' as unknown as number })
    ).toEqual({ weight_kg: null, height_cm: null, age: null, sex: null, activity_level: null, fitness_goal: null })
  })
})

describe('describeProfileSaveError', () => {
  it('401: sessão expirada, e a página deve levar ao login', () => {
    expect(describeProfileSaveError(new ApiError('unauthorized', 'x', { status: 401 }))).toEqual({
      message: SESSION_EXPIRED_MESSAGE,
      unauthorized: true
    })
  })

  it('401 vindo cru do $fetch também é reconhecido', () => {
    const raw = Object.assign(new Error('HTTP 401'), { response: { status: 401 }, statusCode: 401 })
    expect(describeProfileSaveError(raw).unauthorized).toBe(true)
  })

  it('400 com campos: junta as mensagens do servidor, já em português', () => {
    const raw = Object.assign(new Error('HTTP 400'), {
      response: { status: 400 },
      statusCode: 400,
      data: {
        statusCode: 400,
        error: 'ValidationError',
        message: 'Dados inválidos',
        fields: { weight_kg: 'Peso deve estar entre 30 e 300 kg', age: 'Idade deve ser um número inteiro' }
      }
    })
    expect(describeProfileSaveError(raw)).toEqual({
      message: 'Peso deve estar entre 30 e 300 kg Idade deve ser um número inteiro',
      unauthorized: false
    })
  })

  it('400 sem campos usa a mensagem geral', () => {
    const raw = Object.assign(new Error('HTTP 400'), {
      response: { status: 400 },
      statusCode: 400,
      data: { statusCode: 400, error: 'ValidationError', message: 'Informe pelo menos um campo do perfil' }
    })
    expect(describeProfileSaveError(raw).message).toBe('Informe pelo menos um campo do perfil')
  })

  it('erro do servidor e falta de conexão usam texto seguro, sem detalhe técnico', () => {
    const server = Object.assign(new Error('boom P2002'), { response: { status: 500 }, statusCode: 500, data: { message: 'P2002' } })
    expect(describeProfileSaveError(server).message).toMatch(/Algo deu errado/)
    expect(describeProfileSaveError(server).message).not.toContain('P2002')
    expect(describeProfileSaveError(new TypeError('Failed to fetch')).message).toMatch(/conectar/)
    expect(describeProfileSaveError(new TypeError('Failed to fetch')).unauthorized).toBe(false)
  })

  it('429 passa o aviso do servidor', () => {
    const raw = Object.assign(new Error('HTTP 429'), {
      response: { status: 429 },
      statusCode: 429,
      data: { statusCode: 429, error: 'TooManyRequestsError', message: 'Muitas requisições. Tente novamente em 5 minutos.' }
    })
    expect(describeProfileSaveError(raw).message).toBe('Muitas requisições. Tente novamente em 5 minutos.')
  })
})

describe('submitProfile', () => {
  it('envia o corpo completo e devolve o perfil salvo', async () => {
    const save = vi.fn().mockResolvedValue(fullProfile)
    const outcome = await submitProfile({ save }, parseValues(PROFILE_FIELDS, profileToValues(fullProfile)))
    expect(save).toHaveBeenCalledTimes(1)
    expect(Object.keys(save.mock.calls[0][0]).sort()).toEqual([...PROFILE_FIELD_NAMES].sort())
    expect(outcome).toEqual({ status: 'saved', profile: fullProfile })
  })

  it('falha da API vira "failed" com mensagem pronta, sem lançar', async () => {
    const save = vi.fn().mockRejectedValue(new ApiError('network', 'Não foi possível conectar. Verifique sua conexão com a internet.'))
    const outcome = await submitProfile({ save }, {})
    expect(outcome.status).toBe('failed')
    if (outcome.status === 'failed') expect(outcome.failure.message).toMatch(/conectar/)
  })

  it('erro que não é da API também não lança', async () => {
    const outcome = await submitProfile({ save: vi.fn().mockRejectedValue(new Error('x')) }, {})
    expect(outcome.status).toBe('failed')
  })
})