<script setup lang="ts">
import { AUTH_TOKEN_KEY } from '~/stores/user'
import { hasStoredToken } from '~/utils/auth-guard'
import { safeRedirect } from '~/utils/auth-forms'

// Página privada: fora do sitemap e do robots.txt (nuxt.config) e marcada noindex aqui também.
useHead({
  title: 'Criar conta | FitTools Brasil',
  meta: [
    {
      name: 'description',
      content: 'Crie sua conta gratuita no FitTools para salvar seu perfil de saúde e preencher as calculadoras automaticamente.'
    },
    { name: 'robots', content: 'noindex, nofollow' }
  ]
})

const userStore = useUserStore()
const route = useRoute()
const toast = useToast()

const redirectTarget = computed(() => safeRedirect(route.query.redirect))
// Só repassa ao login um redirect VÁLIDO (nunca o padrão nem um endereço perigoso)
const forwardedRedirect = computed(() => safeRedirect(route.query.redirect, '') || undefined)

// Quem já está logado não precisa criar conta
onMounted(() => {
  if (userStore.isAuthenticated || hasStoredToken(localStorage, AUTH_TOKEN_KEY)) {
    void navigateTo(redirectTarget.value, { replace: true })
  }
})

async function onSuccess({ redirectTo }: { redirectTo: string }) {
  // Carrega o perfil de saúde em segundo plano (as calculadoras usam para preencher os campos)
  void userStore.fetchUserData()
  toast.success('Conta criada com sucesso! Bem-vindo ao FitTools.')
  // O formulário segue bloqueado até a navegação terminar (evita um segundo envio)
  await navigateTo(redirectTo, { replace: true })
}
</script>

<template>
  <div class="mx-auto w-full max-w-md px-5 py-12 md:py-16">
    <header class="mb-6 text-center">
      <h1 id="registro-title" class="text-3xl font-black tracking-tight text-white">Criar conta</h1>
      <p class="mt-2 text-muted">É grátis. Salve seu perfil e preencha as calculadoras sozinho.</p>
    </header>

    <section class="rounded-[18px] border border-line bg-card-bg p-6">
      <AuthRegisterForm labelledby="registro-title" :redirect="route.query.redirect" @success="onSuccess" />
    </section>

    <p class="mt-6 text-center text-sm text-muted">
      Já tem conta?
      <NuxtLink
        :to="{ path: '/login', query: forwardedRedirect ? { redirect: forwardedRedirect } : undefined }"
        class="font-bold text-brand"
      >
        Faça login
      </NuxtLink>
    </p>
  </div>
</template>