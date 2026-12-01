<script setup lang="ts">
import { computed, ref, useId } from 'vue'

/**
 * Campo de texto dos formulários de autenticação (email, senha, nome). É só apresentação:
 * quem valida é o formulário, que passa a mensagem pronta em `error`. O campo mostra o estado
 * visual (vermelho para erro) e liga rótulo, ajuda e erro por `for`/`aria-describedby`.
 */
const props = withDefaults(
  defineProps<{
    label: string
    name: string
    type?: 'text' | 'email' | 'password'
    autocomplete?: string
    inputmode?: 'text' | 'email' | 'numeric' | 'decimal'
    placeholder?: string
    /** Texto de apoio abaixo do campo. */
    help?: string
    /** Ids de outros elementos que descrevem o campo (ex.: a lista de requisitos da senha). */
    describedby?: string
    /** Mensagem de erro (null/undefined = sem erro). */
    error?: string | null
    /** Só mostra o erro depois que o usuário mexeu no campo ou tentou enviar. */
    showValidation?: boolean
    /** Em campos de senha, mostra o botão "Mostrar/Ocultar". */
    revealable?: boolean
    disabled?: boolean
  }>(),
  {
    type: 'text',
    autocomplete: undefined,
    inputmode: undefined,
    placeholder: undefined,
    help: undefined,
    describedby: undefined,
    error: undefined,
    showValidation: false,
    revealable: false,
    disabled: false
  }
)

const model = defineModel<string>({ default: '' })
const emit = defineEmits<{ blur: [] }>()

const uid = useId()
const inputId = `${uid}-input`
const helpId = `${uid}-help`
const errorId = `${uid}-error`

const revealed = ref(false)
const inputType = computed(() => (props.type === 'password' && revealed.value ? 'text' : props.type))
const hasError = computed(() => props.showValidation && !!props.error)
const describedBy = computed(
  () => [props.help ? helpId : '', hasError.value ? errorId : '', props.describedby ?? ''].filter(Boolean).join(' ') || undefined
)

function onInput(event: Event) {
  model.value = (event.target as HTMLInputElement).value
}

/** Leva o foco ao campo (usado pelo formulário no primeiro campo com erro). */
function focus() {
  document.getElementById(inputId)?.focus()
}

defineExpose({ focus })
</script>

<template>
  <div class="min-w-0">
    <label :for="inputId" class="mb-1.5 block text-xs font-bold uppercase tracking-wider text-muted">
      {{ label }}
    </label>

    <div class="relative">
      <input
        :id="inputId"
        :name="name"
        :type="inputType"
        :value="model"
        :autocomplete="autocomplete"
        :inputmode="inputmode"
        :placeholder="placeholder"
        :disabled="disabled"
        :aria-invalid="hasError ? 'true' : undefined"
        :aria-describedby="describedBy"
        aria-required="true"
        autocapitalize="none"
        spellcheck="false"
        class="w-full rounded-xl border bg-site-bg py-3 pl-3.5 text-base text-ink placeholder:text-muted/60 disabled:opacity-60"
        :class="[hasError ? 'border-danger' : 'border-line-2 focus:border-brand', revealable ? 'pr-24' : 'pr-3.5']"
        @input="onInput"
        @blur="emit('blur')"
      />
      <button
        v-if="revealable"
        type="button"
        class="absolute inset-y-0 right-1 min-w-[5rem] rounded-lg px-3 text-sm font-semibold text-muted transition-colors hover:text-brand"
        :aria-pressed="revealed"
        :aria-controls="inputId"
        :disabled="disabled"
        @click="revealed = !revealed"
      >
        {{ revealed ? 'Ocultar' : 'Mostrar' }}
        <span class="sr-only"> a senha</span>
      </button>
    </div>

    <p v-if="help" :id="helpId" class="mt-1.5 text-[0.72rem] text-muted">{{ help }}</p>
    <p v-if="hasError" :id="errorId" class="mt-1.5 text-[0.8rem] font-semibold text-danger">{{ error }}</p>
  </div>
</template>