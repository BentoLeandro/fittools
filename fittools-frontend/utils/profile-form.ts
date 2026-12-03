// Regras do formulário do perfil de saúde (Task 8.1). Funções puras: sem Vue/Nuxt, testáveis em Node.
// As faixas espelham o backend (fittools-backend/src/schemas/user.schema.ts); quem decide de verdade
// é sempre o servidor.

import type { ActivityLevel, FitnessGoal, HealthProfile, HealthProfileInput, Sex } from '../types/api'
import type { FieldConfig, FormValues, ParsedValues } from '../types/calculator-ui'
import { toApiError } from './api-client'
import { ACTIVITY_LEVELS } from './calories-result'
import { SESSION_EXPIRED_MESSAGE } from './session-restore'

export const PROFILE_FIELD_NAMES = ['weight_kg', 'height_cm', 'age', 'sex', 'activity_level', 'fitness_goal'] as const
export type ProfileFieldName = (typeof PROFILE_FIELD_NAMES)[number]

export const PROFILE_SAVED_MESSAGE = 'Perfil atualizado com sucesso!'

const SEXES: ReadonlyArray<Sex> = ['male', 'female']
const ACTIVITY_KEYS: ReadonlyArray<ActivityLevel> = ACTIVITY_LEVELS.map(level => level.profileKey)

export const FITNESS_GOALS: ReadonlyArray<{ value: FitnessGoal; label: string }> = [
  { value: 'weight_loss', label: 'Perder peso' },
  { value: 'maintenance', label: 'Manter o peso' },
  { value: 'muscle_gain', label: 'Ganhar massa muscular' },
  { value: 'athletic_performance', label: 'Melhorar o desempenho atlético' }
]
const GOAL_KEYS: ReadonlyArray<FitnessGoal> = FITNESS_GOALS.map(goal => goal.value)

/** Todos os campos são opcionais: o perfil pode ser parcial (Requisito 5). */
export const PROFILE_FIELDS: FieldConfig[] = [
  { type: 'number', name: 'weight_kg', label: 'Peso', unit: 'kg', placeholder: '75', min: 30, max: 300, maxDecimals: 2, required: false },
  { type: 'number', name: 'height_cm', label: 'Altura', unit: 'cm', placeholder: '175', min: 120, max: 230, maxDecimals: 2, required: false },
  { type: 'number', name: 'age', label: 'Idade', unit: 'anos', placeholder: '28', min: 14, max: 100, integer: true, required: false },
  {
    type: 'radio',
    name: 'sex',
    label: 'Sexo biológico',
    required: false,
    options: [
      { value: 'male', label: 'Masculino' },
      { value: 'female', label: 'Feminino' }
    ]
  },
  {
    type: 'select',
    name: 'activity_level',
    label: 'Nível de atividade',
    full: true,
    required: false,
    options: ACTIVITY_LEVELS.map(level => ({ value: level.profileKey, label: `${level.label} — ${level.description}` }))
  },
  {
    type: 'select',
    name: 'fitness_goal',
    label: 'Objetivo',
    full: true,
    required: false,
    options: FITNESS_GOALS.map(goal => ({ value: goal.value, label: goal.label }))
  }
]

/** Número como o brasileiro digita: 71.5 vira "71,5". */
function numberToText(value: number | null | undefined): string {
  return typeof value === 'number' && Number.isFinite(value) ? String(value).replace('.', ',') : ''
}

/** Perfil salvo -> valores do formulário (sempre texto). Sem perfil, tudo vazio. */
export function profileToValues(profile: HealthProfile | null | undefined): FormValues {
  return {
    weight_kg: numberToText(profile?.weight_kg),
    height_cm: numberToText(profile?.height_cm),
    age: numberToText(profile?.age),
    sex: profile?.sex ?? '',
    activity_level: profile?.activity_level ?? '',
    fitness_goal: profile?.fitness_goal ?? ''
  }
}

function numberOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

function choiceOrNull<T extends string>(value: unknown, allowed: ReadonlyArray<T>): T | null {
  return typeof value === 'string' && (allowed as ReadonlyArray<string>).includes(value) ? (value as T) : null
}

/**
 * Valores já validados -> corpo do `PUT /users/me/profile`. O PUT SUBSTITUI o perfil inteiro
 * (Requisito 5.6), então os seis campos vão sempre; campo vazio vai como `null`, que o servidor
 * entende como "apagar este dado".
 */
export function valuesToInput(parsed: ParsedValues): HealthProfileInput {
  return {
    weight_kg: numberOrNull(parsed.weight_kg),
    height_cm: numberOrNull(parsed.height_cm),
    age: numberOrNull(parsed.age),
    sex: choiceOrNull(parsed.sex, SEXES),
    activity_level: choiceOrNull(parsed.activity_level, ACTIVITY_KEYS),
    fitness_goal: choiceOrNull(parsed.fitness_goal, GOAL_KEYS)
  }
}

export interface ProfileSaveFailure {
  /** Mensagem pronta para mostrar acima do botão. */
  message: string
  /** A sessão acabou: quem chamou leva a pessoa ao login. */
  unauthorized: boolean
}

/** Traduz o erro do salvamento para texto em português. Nunca expõe texto técnico. */
export function describeProfileSaveError(error: unknown): ProfileSaveFailure {
  const apiError = toApiError(error)

  if (apiError.kind === 'unauthorized') return { message: SESSION_EXPIRED_MESSAGE, unauthorized: true }

  if (apiError.kind === 'validation' && apiError.fields) {
    // As mensagens por campo do servidor já vêm em português ("Peso deve estar entre 30 e 300 kg")
    const messages = Object.values(apiError.fields).filter(text => text.trim() !== '')
    if (messages.length > 0) return { message: messages.join(' '), unauthorized: false }
  }

  return { message: apiError.message, unauthorized: false }
}

export interface ProfileSaveDeps {
  /** O `userStore.updateHealthProfile`. */
  save: (input: HealthProfileInput) => Promise<HealthProfile>
}

export type ProfileSaveOutcome =
  | { status: 'saved'; profile: HealthProfile }
  | { status: 'failed'; failure: ProfileSaveFailure }

/** Envia o perfil e traduz o resultado. Nunca lança. */
export async function submitProfile(deps: ProfileSaveDeps, parsed: ParsedValues): Promise<ProfileSaveOutcome> {
  try {
    const profile = await deps.save(valuesToInput(parsed))
    return { status: 'saved', profile }
  } catch (error) {
    return { status: 'failed', failure: describeProfileSaveError(error) }
  }
}