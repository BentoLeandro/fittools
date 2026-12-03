// Pré-preenchimento das calculadoras com o perfil de saúde (Task 8.2). Funções puras: sem Vue/Nuxt.

import type { HealthProfile } from '../types/api'
import type { FieldConfig, FormValues } from '../types/calculator-ui'
import { ACTIVITY_LEVELS } from './calories-result'
import { validateField } from './field-validation'
import { profileToValues } from './profile-form'

/**
 * De onde vem o valor de cada campo das calculadoras. A chave é o `name` do campo na calculadora
 * (kg, cm, age, sex, act); campos que não estão aqui (carga, repetições, pescoço...) nunca são mexidos.
 */
const SOURCES: Record<string, (saved: FormValues) => string | undefined> = {
  kg: (saved) => saved.weight_kg,
  cm: (saved) => saved.height_cm,
  age: (saved) => saved.age,
  sex: (saved) => saved.sex,
  // O perfil guarda o nível por nome (moderately_active); a calculadora usa o fator (1.55)
  act: (saved) => ACTIVITY_LEVELS.find((level) => level.profileKey === saved.activity_level)?.value
}

export interface AutofillResult {
  values: FormValues
  /** Nomes dos campos que receberam valor do perfil. */
  filled: string[]
}

/**
 * Preenche os campos da calculadora com o perfil, respeitando três regras:
 * 1. Só mexe em campo ainda "intocado": vazio ou com o valor padrão da calculadora. O que a pessoa
 *    já digitou ou escolheu nunca é sobrescrito.
 * 2. Só usa um valor que a própria calculadora aceitaria (mesma validação do formulário). Por isso
 *    quem tem 14 a 17 anos no perfil não recebe a idade na calculadora de calorias, que é para
 *    adultos (mínimo 18): o campo fica vazio, em vez de nascer com um erro.
 * 3. Sem perfil (visitante, ou usuário que ainda não salvou nada), devolve os valores como estavam.
 */
export function applyProfileToValues(
  fields: FieldConfig[],
  values: FormValues,
  profile: HealthProfile | null | undefined
): AutofillResult {
  if (!profile) return { values, filled: [] }

  const saved = profileToValues(profile)
  const next: FormValues = { ...values }
  const filled: string[] = []

  for (const field of fields) {
    const source = SOURCES[field.name]
    if (!source || filled.includes(field.name)) continue

    const candidate = source(saved)
    if (!candidate) continue

    const current = (values[field.name] ?? '').trim()
    const untouched = current === '' || current === (field.default ?? '')
    if (!untouched || current === candidate) continue

    if (validateField(field, candidate) !== null) continue

    next[field.name] = candidate
    filled.push(field.name)
  }

  return filled.length > 0 ? { values: next, filled } : { values, filled: [] }
}