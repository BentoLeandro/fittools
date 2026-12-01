<script setup lang="ts">
import type { AuthResponse, User } from '~/types/api'
import {
  submitLogin,
  validateLogin,
  type LoginErrors,
  type LoginFailure,
  type LoginField,
  type LoginValues
} from '~/utils/auth-forms'

/**
 * Formulário de login: campos, validação, envio e foco. Quem usa decide o que fazer depois:
 * `success` traz o usuário e o destino já validado (`redirectTo`); `error` traz o erro da API já
 * traduzido para português. Erros de preenchimento (campo vazio, email inválido) não emitem `error`:
 * ficam no próprio formulário.
 *
 * Depois do `success` o formulário continua bloqueado ("Entrando…"): quem recebe o evento sai da
 * página, e reabrir o botão antes disso permitiria um segundo envio.
 */
const props = defineProps<{
  /** Valor bruto do parâmetro `redirect` da URL. O formulário valida e devolve só um caminho seguro. */
  redirect?: unknown
  /** Id do título que nomeia o formulário (aria-labelledby). */
  labelledby?: string
}>()

const emit = defineEmits<{
  success: [payload: { user: User; redirectTo: string }]
  error: [failure: LoginFailure]
}>()

const api = useApi()
const userStore = useUserStore()

const values = reactive<LoginValues>({ email: '', password: '' })
const touched = reactive<Record<LoginField, boolean>>({ email: false, password: false })
const submitted = ref(false)
// Estado local (e não useState): o formulário é só desta tela, e um estado compartilhado
// poderia vazar o "carregando" de uma visita para a outra.
const loading = ref(false)
const generalError = ref('')
const serverErrors = ref<LoginErrors>({})

const emailField = ref<{ focus: () => void } | null>(null)
const passwordField = ref<{ focus: () => void } | null>(null)

const clientErrors = computed(() => validateLogin(values))
const errors = computed<LoginErrors>(() => ({ ...clientErrors.value, ...serverErrors.value }))

// A mensagem do servidor para um campo vale até a pessoa editar esse campo.
watch(
  () => values.email,
  () => delete serverErrors.value.email
)
watch(
  () => values.password,
  () => delete serverErrors.value.password
)

function showError(field: LoginField) {
  return submitted.value || touched[field]
}

function focusFirstError() {
  if (errors.value.email) emailField.value?.focus()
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
    const outcome = await submitLogin(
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
    if (outcome.failure.wrongCredentials) {
      // Senha errada costuma ser erro de digitação: limpa e leva o foco de volta a ela
      values.password = ''
      submitted.value = false
      await nextTick()
      passwordField.value?.focus()
    } else {
      await nextTick()
      focusFirstError()
    }
  } finally {
    if (!succeeded) loading.value = false
  }
}
</script>

<template>
  <form novalidate :aria-labelledby="labelledby" :aria-busy="loading ? 'true' : undefined" @submit.prevent="onSubmit">
    <div class="grid gap-4">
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
      <AuthTextField
        ref="passwordField"
        v-model="values.password"
        label="Senha"
        name="password"
        type="password"
        autocomplete="current-password"
        revealable
        :error="errors.password"
        :show-validation="showError('password')"
        :disabled="loading"
        @blur="touched.password = true"
      />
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
      {{ loading ? 'Entrando…' : 'Entrar' }}
    </button>
    <p class="sr-only" role="status">{{ loading ? 'Entrando, aguarde.' : '' }}</p>
  </form>
</template>