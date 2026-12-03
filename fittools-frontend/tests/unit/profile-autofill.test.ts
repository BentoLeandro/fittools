import { afterEach, describe, expect, it, vi } from 'vitest'
import { createApp, nextTick, reactive, ref, type App } from 'vue'
import type { HealthProfile } from '../../types/api'
import type { FieldConfig, FormValues } from '../../types/calculator-ui'
import { ACTIVITY_LEVELS, DEFAULT_ACTIVITY } from '../../utils/calories-result'
import { applyProfileToValues } from '../../utils/profile-autofill'
import { useProfileAutofill } from '../../composables/useProfileAutofill'

// Campos iguais aos da calculadora de calorias (pages/calculadora-de-calorias.vue)
const caloriesFields: FieldConfig[] = [
  {
    type: 'radio',
    name: 'sex',
    label: 'Sexo biológico',
    default: 'male',
    options: [
      { value: 'male', label: 'Masculino' },
      { value: 'female', label: 'Feminino' }
    ]
  },
  { type: 'number', name: 'age', label: 'Idade', unit: 'anos', min: 18, max: 100, integer: true },
  { type: 'number', name: 'kg', label: 'Peso', unit: 'kg', min: 30, max: 300 },
  { type: 'number', name: 'cm', label: 'Altura', unit: 'cm', min: 120, max: 230 },
  {
    type: 'select',
    name: 'act',
    label: 'Nível de atividade',
    default: DEFAULT_ACTIVITY,
    options: ACTIVITY_LEVELS.map((level) => ({ value: level.value, label: level.label }))
  }
]
// Calculadora de frequência cardíaca: idade a partir de 14 e um campo que o perfil não conhece
const heartFields: FieldConfig[] = [
  { type: 'number', name: 'age', label: 'Idade', unit: 'anos', min: 14, max: 100, integer: true },
  { type: 'number', name: 'rest', label: 'FC de repouso', unit: 'bpm', min: 30, max: 120, integer: true, required: false }
]
const defaults: FormValues = { sex: 'male', act: DEFAULT_ACTIVITY }

const profile: HealthProfile = {
  id: 'p1',
  weight_kg: 71.5,
  height_cm: 175,
  age: 30,
  sex: 'female',
  activity_level: 'very_active',
  fitness_goal: 'muscle_gain',
  updated_at: '2030-01-01T00:00:00.000Z'
}

describe('applyProfileToValues', () => {
  it('sem perfil (visitante) devolve exatamente os mesmos valores', () => {
    const values = { ...defaults }
    const result = applyProfileToValues(caloriesFields, values, null)
    expect(result.values).toBe(values)
    expect(result.filled).toEqual([])
    expect(applyProfileToValues(caloriesFields, values, undefined).values).toBe(values)
  })

  it('perfil completo preenche sexo, idade, peso, altura e atividade (fator, não o nome)', () => {
    const result = applyProfileToValues(caloriesFields, { ...defaults }, profile)
    expect(result.values).toEqual({ sex: 'female', age: '30', kg: '71,5', cm: '175', act: '1.725' })
    expect([...result.filled].sort()).toEqual(['act', 'age', 'cm', 'kg', 'sex'])
  })

  it('cada nível de atividade do perfil vira o fator certo', () => {
    for (const level of ACTIVITY_LEVELS) {
      const result = applyProfileToValues(caloriesFields, { ...defaults }, { ...profile, activity_level: level.profileKey })
      expect(result.values.act).toBe(level.value)
    }
  })

  it('não sobrescreve o que a pessoa já digitou ou escolheu', () => {
    const typed: FormValues = { sex: 'female', act: '1.2', kg: '80', cm: '', age: '' }
    const result = applyProfileToValues(caloriesFields, typed, { ...profile, sex: 'male', activity_level: 'extremely_active' })
    expect(result.values).toMatchObject({ sex: 'female', act: '1.2', kg: '80', cm: '175', age: '30' })
    expect([...result.filled].sort()).toEqual(['age', 'cm'])
  })

  it('valor padrão da calculadora conta como "intocado" e é trocado pelo do perfil', () => {
    expect(applyProfileToValues(caloriesFields, { ...defaults }, profile).values.sex).toBe('female')
  })

  it('perfil igual ao padrão não conta como preenchido (nada mudou)', () => {
    const result = applyProfileToValues(caloriesFields, { ...defaults }, { ...profile, sex: 'male', activity_level: 'moderately_active' })
    expect(result.filled).not.toContain('sex')
    expect(result.filled).not.toContain('act')
    expect(result.values.sex).toBe('male')
  })

  it('campo só com espaços conta como vazio', () => {
    expect(applyProfileToValues(caloriesFields, { ...defaults, kg: '   ' }, profile).values.kg).toBe('71,5')
  })

  it('idade de 14 a 17 anos NÃO vai para a calculadora de adultos (mínimo 18)...', () => {
    for (const age of [14, 17]) {
      const result = applyProfileToValues(caloriesFields, { ...defaults }, { ...profile, age })
      expect(result.values.age).toBeUndefined()
      expect(result.filled).not.toContain('age')
    }
    expect(applyProfileToValues(caloriesFields, { ...defaults }, { ...profile, age: 18 }).values.age).toBe('18')
  })

  it('...mas vai para a de frequência cardíaca (mínimo 14), onde é válida', () => {
    expect(applyProfileToValues(heartFields, {}, { ...profile, age: 16 }).values.age).toBe('16')
  })

  it('valor fora da faixa da calculadora não é preenchido', () => {
    const strict: FieldConfig[] = [{ type: 'number', name: 'kg', label: 'Peso', unit: 'kg', min: 40, max: 200 }]
    expect(applyProfileToValues(strict, {}, { ...profile, weight_kg: 35 }).filled).toEqual([])
    expect(applyProfileToValues(strict, {}, { ...profile, weight_kg: 250 }).filled).toEqual([])
    expect(applyProfileToValues(strict, {}, { ...profile, weight_kg: 40 }).values.kg).toBe('40')
  })

  it('perfil parcial preenche só o que existe', () => {
    const partial: HealthProfile = { ...profile, weight_kg: null, age: null, sex: null, activity_level: null }
    const result = applyProfileToValues(caloriesFields, { ...defaults }, partial)
    expect(result.filled).toEqual(['cm'])
    expect(result.values).toEqual({ ...defaults, cm: '175' })
  })

  it('campos que o perfil não conhece nunca são mexidos', () => {
    const result = applyProfileToValues(heartFields, { rest: '60' }, profile)
    expect(result.values.rest).toBe('60')
    const noSource: FieldConfig[] = [{ type: 'number', name: 'w', label: 'Carga', unit: 'kg', min: 1, max: 600 }]
    expect(applyProfileToValues(noSource, {}, profile).filled).toEqual([])
  })

  it('não altera o objeto recebido', () => {
    const values = { ...defaults }
    const copy = { ...values }
    applyProfileToValues(caloriesFields, values, profile)
    expect(values).toEqual(copy)
  })

  it('devolve o mesmo objeto quando não há nada a preencher', () => {
    const values = { sex: 'female', act: '1.725', age: '30', kg: '71,5', cm: '175' }
    expect(applyProfileToValues(caloriesFields, values, profile).values).toBe(values)
  })
})

describe('useProfileAutofill', () => {
  const apps: App[] = []
  afterEach(() => {
    apps.splice(0).forEach((app) => app.unmount())
    vi.unstubAllGlobals()
  })

  function mountWith(store: { healthProfile: HealthProfile | null }, initial: FormValues = { ...defaults }) {
    vi.stubGlobal('useUserStore', () => store)
    const values = ref<FormValues>(initial)
    let autofilled!: { value: string[] }
    const app = createApp({
      setup() {
        autofilled = useProfileAutofill(caloriesFields, values).autofilled
        return () => null
      }
    })
    app.mount(document.createElement('div'))
    apps.push(app)
    return { values, autofilled: () => autofilled.value }
  }

  it('visitante: nada muda e nada é avisado', async () => {
    const view = mountWith(reactive({ healthProfile: null as HealthProfile | null }))
    await nextTick()
    expect(view.values.value).toEqual(defaults)
    expect(view.autofilled()).toEqual([])
  })

  it('perfil já carregado quando a tela abre: preenche logo depois da montagem', async () => {
    const view = mountWith(reactive({ healthProfile: profile as HealthProfile | null }))
    await nextTick()
    expect(view.values.value).toMatchObject({ sex: 'female', age: '30', kg: '71,5', cm: '175', act: '1.725' })
    expect([...view.autofilled()].sort()).toEqual(['act', 'age', 'cm', 'kg', 'sex'])
  })

  it('perfil que chega depois (a API demora) também preenche', async () => {
    const store = reactive({ healthProfile: null as HealthProfile | null })
    const view = mountWith(store)
    await nextTick()
    expect(view.autofilled()).toEqual([])
    store.healthProfile = profile
    await nextTick()
    expect(view.values.value.kg).toBe('71,5')
    expect(view.autofilled()).toContain('kg')
  })

  it('o que a pessoa digitou antes de o perfil chegar é preservado', async () => {
    const store = reactive({ healthProfile: null as HealthProfile | null })
    const view = mountWith(store, { ...defaults, kg: '90' })
    await nextTick()
    store.healthProfile = profile
    await nextTick()
    expect(view.values.value.kg).toBe('90')
    expect(view.values.value.cm).toBe('175')
    expect(view.autofilled()).not.toContain('kg')
  })

  it('o aviso acumula os campos preenchidos em momentos diferentes', async () => {
    const store = reactive({ healthProfile: null as HealthProfile | null })
    const view = mountWith(store)
    await nextTick()
    store.healthProfile = { ...profile, height_cm: null, age: null, sex: null, activity_level: null }
    await nextTick()
    expect(view.autofilled()).toEqual(['kg'])
    store.healthProfile = { ...profile, age: null, sex: null, activity_level: null }
    await nextTick()
    expect([...view.autofilled()].sort()).toEqual(['cm', 'kg'])
  })

  it('o preenchimento não acontece durante a montagem (só depois), para não quebrar a hidratação', () => {
    vi.stubGlobal('useUserStore', () => reactive({ healthProfile: profile as HealthProfile | null }))
    const values = ref<FormValues>({ ...defaults })
    let duringSetup: FormValues | undefined
    const app = createApp({
      setup() {
        useProfileAutofill(caloriesFields, values)
        duringSetup = { ...values.value }
        return () => null
      }
    })
    app.mount(document.createElement('div'))
    apps.push(app)
    expect(duringSetup).toEqual(defaults)
  })

  it('depois que a tela sai, mudanças no perfil não mexem mais nos valores', async () => {
    const store = reactive({ healthProfile: null as HealthProfile | null })
    const view = mountWith(store)
    await nextTick()
    apps.splice(0).forEach((app) => app.unmount())
    store.healthProfile = profile
    await nextTick()
    expect(view.values.value).toEqual(defaults)
  })
})