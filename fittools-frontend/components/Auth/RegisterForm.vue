<script setup lang="ts">
import type { AuthResponse, User } from '~/types/api'
import {
  submitRegister,
  validateRegister,
  type RegisterErrors,
  type RegisterFailure,
  type RegisterField,
  type RegisterValues
} from '~/utils/register-form'

/**
 * Formulário de cadastro: campos, validação, indicador de força da senha, envio e foco. Quem usa
 * decide o que fazer depois: `success` traz o usuário e o destino já validado (`redirectTo`); `error`
 * traz o erro da API já traduzido para português. Erros de preenchimento não emitem `error`: ficam
 * no próprio formulário.
 *
 * Depois do `success` o formulário continua bloqueado ("Criando conta…"): quem recebe o evento sai
 * da página, e reabrir o botão antes disso permitiria um segundo envio (e um cadastro duplicado).
 */
const props = defineProps<{
  /** Valor bruto do parâmetro `redirect` da URL. O formulário valida e devolve só um caminho seguro. */
  redirect?: unknown
  /** Id do título que nomeia o formulário (aria-labelledby). */
  labelledby?: string
}>()

const emit = defineEmits<{
  success: [payload: { user: User; redirectTo: string }]
  error: [failure: RegisterFailure]
}>()

const api = useApi()
const userStore = useUserStore()

const values = reactive<RegisterValues>({ name: '', email: '', password: '' })
const touched = reactive<Record<RegisterField, boolean>>({ name: false, email: false, password: false })
const submitted = ref(false)
const loading = ref(false)
const generalError = ref('')
const serverErrors = ref<RegisterErrors>({})

const nameField = ref<{ focus: () => void } | null>(null)
const emailField = ref<{ focus: () => void } | null>(null)
const passwordField = ref<{ focus: () => void } | null>(null)

const clientErrors = computed(() => validateRegister(values))
const errors = computed<RegisterErrors>(() => ({ ...clientErrors.value, ...serverErrors.value }))

// A mensagem do servidor para um campo vale até a pessoa editar esse campo.
watch(() => values.name, () => delete serverErrors.value.name)
watch(() => values.email, () => delete serverErrors.value.email)
watch(() => values.password, () => delete serverErrors.value.password)

function showError(field: RegisterField) {
  return submitted.value || touched[field]
}

function focusFirstError() {
  if (errors.value.name) nameField.value?.focus()
  else if (errors.value.email) emailField.value?.focus()
  else if (errors.value.password) passwordField.value?.focus()
}

async function onSubmit() {
  if (loading.value) return
  submitted.value = true
  generalError.value = ''
  serverErrors.value = {}
  loading.value = true
  let succeeded = false

  try {
    const outcome = await submitRegister(
      {
        post: (path, body) => api.post<AuthResponse>(path, body),
        onLogin: (token, user) => userStore.login(token, user)
      },
      values,
      props.redirect
    )

    if (outcome.status === 'success') {
      succeeded = true
      emit('success', { user: outcome.user, redirectTo: outcome.redirectTo })
      return
    }

    // Reabilita os campos ANTES de levar o foco: um campo desabilitado não recebe foco
    loading.value = false
    await nextTick()

    if (outcome.status === 'invalid') {
      focusFirstError()
      return
    }

    generalError.value = outcome.failure.message
    serverErrors.value = outcome.failure.fields
    emit('error', outcome.failure)
    await nextTick()
    if (outcome.failure.emailTaken) emailField.value?.focus()
    else focusFirstError()
  } finally {
    if (!succeeded) loading.value = false
  }
}
</script>

<template>
  <form novalidate :aria-labelledby="labelledby" :aria-busy="loading ? 'true' : undefined" @submit.prevent="onSubmit">
    <div class="grid gap-4">
      <AuthTextField
        ref="nameField"
        v-model="values.name"
        label="Nome"
        name="name"
        autocomplete="name"
        placeholder="Maria da Silva"
        :error="errors.name"
        :show-validation="showError('name')"
        :disabled="loading"
        @blur="touched.name = true"
      />
      <AuthTextField
        ref="emailField"
        v-model="values.email"
        label="Email"
        name="email"
        type="email"
        inputmode="email"
        autocomplete="email"
        placeholder="nome@exemplo.com"
        :error="errors.email"
        :show-validation="showError('email')"
        :disabled="loading"
        @blur="touched.email = true"
      />
      <div>
        <AuthTextField
          ref="passwordField"
          v-model="values.password"
          label="Senha"
          name="password"
          type="password"
          autocomplete="new-password"
          revealable
          describedby="senha-requisitos"
          :error="errors.password"
          :show-validation="showError('password')"
          :disabled="loading"
          @blur="touched.password = true"
        />
        <AuthPasswordStrength id="senha-requisitos" :password="values.password" />
      </div>
    </div>

    <!-- role=alert: o leitor de tela anuncia o erro assim que aparece -->
    <p v-if="generalError" role="alert" class="mt-4 text-[0.88rem] font-semibold text-danger">
      {{ generalError }}
    </p>

    <button type="submit" class="btn btn-primary mt-5 w-full gap-2 py-3.5 text-base disabled:opacity-80" :disabled="loading">
      <svg
        v-if="loading"
        aria-hidden="true"
        viewBox="0 0 24 24"
        class="h-5 w-5 animate-spin motion-reduce:animate-none"
        fill="none"
      >
        <circle cx="12" cy="12" r="9" stroke="currentColor" stroke-opacity="0.25" stroke-width="3" />
        <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" stroke-width="3" stroke-linecap="round" />
      </svg>
      {{ loading ? 'Criando conta…' : 'Criar conta' }}
    </button>
    <p class="sr-only" role="status">{{ loading ? 'Criando sua conta, aguarde.' : '' }}</p>
  </form>
</template>