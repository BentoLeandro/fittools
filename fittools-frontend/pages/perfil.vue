<script setup lang="ts">
import type { ParsedValues } from '~/types/calculator-ui'
import { buildLoginRedirect } from '~/utils/auth-guard'
import {
  PROFILE_FIELDS,
  PROFILE_SAVED_MESSAGE,
  profileToValues,
  submitProfile
} from '~/utils/profile-form'
import { announceSessionExpired } from '~/utils/session-restore'

// Página privada: exige login (middleware auth) e fica fora do sitemap e do robots.txt (nuxt.config).
definePageMeta({ middleware: 'auth' })

usePageSeo('/perfil')

const userStore = useUserStore()
const route = useRoute()
const toast = useToast()

type Status = 'loading' | 'ready' | 'error'
// O HTML gerado no build e a primeira renderização no navegador mostram sempre "carregando":
// o perfil só existe depois que a API responde, e isso evita erro de hidratação.
const status = ref<Status>('loading')
const values = ref(profileToValues(null))
const saving = ref(false)
const saveError = ref('')

const updatedAt = computed(() => {
  const iso = userStore.healthProfile?.updated_at
  if (!iso) return ''
  const date = new Date(iso)
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('pt-BR')
})

// Uma mensagem de erro do servidor vale até a pessoa mexer em qualquer campo.
watch(values, () => (saveError.value = ''), { deep: true })

function goToLogin() {
  // replace: o "voltar" do navegador não deve cair de novo numa página que redireciona.
  return navigateTo(buildLoginRedirect(route), { replace: true })
}

async function load() {
  status.value = 'loading'
  const loaded = await userStore.fetchUserData()
  if (!userStore.isAuthenticated) {
    // Token recusado pela API (a busca já encerrou a sessão): volta ao login e depois a esta página.
    announceSessionExpired(toast)
    await goToLogin()
    return
  }
  if (!loaded) {
    status.value = 'error'
    return
  }
  values.value = profileToValues(userStore.healthProfile)
  status.value = 'ready'
}

onMounted(load)

async function onSubmit(parsed: ParsedValues) {
  if (saving.value) return
  saving.value = true
  saveError.value = ''
  try {
    const outcome = await submitProfile({ save: input => userStore.updateHealthProfile(input) }, parsed)
    if (outcome.status === 'saved') {
      toast.success(PROFILE_SAVED_MESSAGE)
      return
    }
    if (outcome.failure.unauthorized) {
      announceSessionExpired(toast)
      await goToLogin()
      return
    }
    saveError.value = outcome.failure.message
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <div class="mx-auto w-full max-w-2xl px-5 py-12 md:py-16">
    <header class="mb-6">
      <h1 class="text-3xl font-black tracking-tight text-white">Meu perfil</h1>
      <p class="mt-2 text-muted">Seus dados ficam salvos para preencher as calculadoras automaticamente.</p>
    </header>

    <!-- Carregando: um esqueleto com a MESMA estrutura e medidas do conteúdo final (dois cartões, a grade
         de campos e o botão). Assim o rodapé e o resto da página não saltam quando os dados chegam
         (deslocamento de layout, CLS). Os blocos são decorativos; o leitor de tela recebe só o aviso. -->
    <div v-if="status === 'loading'" aria-busy="true">
      <p role="status" class="sr-only">Carregando seu perfil…</p>
      <div aria-hidden="true" class="motion-safe:animate-pulse">
        <section class="mb-6 rounded-[18px] border border-line bg-card-bg p-6">
          <div class="mb-4 h-7 w-20 rounded bg-line"></div>
          <div class="grid gap-4 sm:grid-cols-2">
            <div v-for="n in 2" :key="n" class="min-w-0">
              <div class="mb-1 h-4 w-12 rounded bg-line"></div>
              <div class="h-6 w-40 max-w-full rounded bg-line/70"></div>
            </div>
          </div>
        </section>

        <section class="rounded-[18px] border border-line bg-card-bg p-6">
          <div class="h-7 w-40 rounded bg-line"></div>
          <div class="mb-5 mt-1 h-10 rounded bg-line/70 sm:h-5"></div>
          <div class="grid gap-4 sm:grid-cols-2">
            <div v-for="n in 3" :key="`campo-${n}`" class="min-w-0">
              <div class="mb-1.5 h-4 w-16 rounded bg-line"></div>
              <div class="h-[50px] rounded-xl border border-line-2 bg-site-bg"></div>
            </div>
            <div class="min-w-0 sm:col-span-2">
              <div class="mb-1.5 h-4 w-28 rounded bg-line"></div>
              <div class="flex gap-2">
                <div class="h-[46px] w-28 rounded-xl border border-line-2 bg-site-bg"></div>
                <div class="h-[46px] w-24 rounded-xl border border-line-2 bg-site-bg"></div>
              </div>
            </div>
            <div v-for="n in 2" :key="`lista-${n}`" class="min-w-0 sm:col-span-2">
              <div class="mb-1.5 h-4 w-32 rounded bg-line"></div>
              <div class="h-[50px] rounded-xl border border-line-2 bg-site-bg"></div>
            </div>
          </div>
          <div class="mt-5 h-[52px] w-full rounded-xl bg-line sm:w-44"></div>
        </section>
      </div>
    </div>

    <!-- Falha ao carregar (sem conexão ou erro do servidor): a sessão continua valendo -->
    <section v-else-if="status === 'error'" class="rounded-[18px] border border-line bg-card-bg p-6">
      <p role="alert" class="font-semibold text-danger">Não foi possível carregar seu perfil.</p>
      <p class="mt-1 text-sm text-muted">Verifique sua conexão com a internet e tente novamente.</p>
      <button type="button" class="btn btn-primary mt-4" @click="load">Tentar novamente</button>
    </section>

    <template v-else>
      <section class="mb-6 rounded-[18px] border border-line bg-card-bg p-6" aria-labelledby="perfil-conta">
        <h2 id="perfil-conta" class="mb-4 text-lg font-bold text-white">Conta</h2>
        <dl class="grid gap-4 sm:grid-cols-2">
          <div class="min-w-0">
            <dt class="mb-1 text-xs font-bold uppercase tracking-wider text-muted">Nome</dt>
            <dd class="break-words text-ink">{{ userStore.user?.name }}</dd>
          </div>
          <div class="min-w-0">
            <dt class="mb-1 text-xs font-bold uppercase tracking-wider text-muted">Email</dt>
            <dd class="break-all text-ink">{{ userStore.user?.email }}</dd>
          </div>
        </dl>
      </section>

      <section class="rounded-[18px] border border-line bg-card-bg p-6" aria-labelledby="perfil-saude">
        <h2 id="perfil-saude" class="text-lg font-bold text-white">Perfil de saúde</h2>
        <p class="mb-5 mt-1 text-sm text-muted">
          Todos os campos são opcionais. Só você vê estes dados.
          <template v-if="updatedAt">Última atualização em {{ updatedAt }}.</template>
        </p>

        <CalculatorForm
          v-model="values"
          :fields="PROFILE_FIELDS"
          :loading="saving"
          :error="saveError"
          action-verb="salvar"
          @submit="onSubmit"
        >
          <template #actions="{ loading }">
            <button
              type="submit"
              class="btn btn-primary w-full gap-2 py-3.5 text-base disabled:opacity-80 sm:w-auto sm:px-7"
              :disabled="loading"
            >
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
              {{ loading ? 'Salvando…' : 'Salvar Perfil' }}
            </button>
            <p class="sr-only" role="status">{{ loading ? 'Salvando seu perfil, aguarde.' : '' }}</p>
          </template>
        </CalculatorForm>
      </section>
    </template>
  </div>
</template>