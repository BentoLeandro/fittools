<script setup lang="ts">
import { computed } from 'vue'
import { PASSWORD_MIN_LENGTH } from '~/utils/auth-forms'
import { passwordStrength } from '~/utils/register-form'

/**
 * Indicador de força e lista de requisitos da senha. A força aparece em TEXTO (fraca, média, forte)
 * além das cores, e cada requisito diz se foi atendido por texto, não só pelo ícone.
 */
const props = defineProps<{
  password: string
  /** Id usado pelo campo da senha em aria-describedby. */
  id: string
}>()

const strength = computed(() => passwordStrength(props.password))

const requirements = computed(() => [
  { key: 'length', text: `Pelo menos ${PASSWORD_MIN_LENGTH} caracteres`, ok: strength.value.requirements.length },
  { key: 'upper', text: 'Uma letra maiúscula', ok: strength.value.requirements.upper },
  { key: 'lower', text: 'Uma letra minúscula', ok: strength.value.requirements.lower },
  { key: 'digit', text: 'Um número', ok: strength.value.requirements.digit }
])

const barColor = computed(() => {
  switch (strength.value.level) {
    case 'weak':
      return 'bg-danger'
    case 'medium':
      return 'bg-gold'
    case 'strong':
      return 'bg-brand'
    default:
      return 'bg-line-2'
  }
})
</script>

<template>
  <div :id="id" class="mt-2.5 text-[0.78rem]">
    <div class="flex items-center gap-3">
      <div class="flex flex-1 gap-1" aria-hidden="true">
        <span
          v-for="segment in 3"
          :key="segment"
          class="h-1.5 flex-1 rounded-full transition-colors"
          :class="segment <= strength.score ? barColor : 'bg-line-2'"
        />
      </div>
      <p class="min-w-[9.5rem] text-right text-muted" aria-live="polite">
        <template v-if="strength.level === 'empty'">{{ strength.label }}</template>
        <template v-else>
          Senha <b class="font-bold text-white">{{ strength.label }}</b>
        </template>
      </p>
    </div>

    <p v-if="strength.hint" class="mt-1.5 text-gold">{{ strength.hint }}</p>

    <ul class="mt-2 grid list-none gap-x-4 gap-y-1 p-0 sm:grid-cols-2" aria-label="Requisitos da senha">
      <li v-for="item in requirements" :key="item.key" class="flex items-center gap-1.5" :class="item.ok ? 'text-brand' : 'text-muted'">
        <span aria-hidden="true" class="w-4 text-center font-bold">{{ item.ok ? '✓' : '○' }}</span>
        {{ item.text }}<span class="sr-only">{{ item.ok ? ': atendido' : ': ainda não atendido' }}</span>
      </li>
    </ul>
  </div>
</template>