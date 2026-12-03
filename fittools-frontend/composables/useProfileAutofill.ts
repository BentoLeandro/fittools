import { onMounted, ref, watch, type Ref } from 'vue'
import type { FieldConfig, FormValues } from '../types/calculator-ui'
import { applyProfileToValues } from '../utils/profile-autofill'

/**
 * Pré-preenche a calculadora com o perfil de saúde de quem está logado (Task 8.2).
 * Visitantes veem os campos como sempre. O preenchimento acontece só depois da montagem, então o
 * HTML gerado no build e a primeira renderização continuam iguais (sem erro de hidratação), e
 * acompanha o perfil: se ele chegar da API depois, os campos ainda intocados são preenchidos.
 * Ver `applyProfileToValues` para as regras (nunca sobrescreve o que a pessoa digitou).
 *
 * Devolve `autofilled`: nomes dos campos preenchidos, para a tela avisar de onde vieram.
 */
export function useProfileAutofill(fields: FieldConfig[], values: Ref<FormValues>) {
  const userStore = useUserStore()
  const autofilled = ref<string[]>([])

  onMounted(() => {
    watch(
      () => userStore.healthProfile,
      (profile) => {
        const result = applyProfileToValues(fields, values.value, profile)
        if (result.filled.length === 0) return
        values.value = result.values
        autofilled.value = [...new Set([...autofilled.value, ...result.filled])]
      },
      { immediate: true }
    )
  })

  return { autofilled }
}