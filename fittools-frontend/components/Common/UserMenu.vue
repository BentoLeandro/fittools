<script setup lang="ts">
import { getInitials } from '~/utils/user-initials'

/**
 * Avatar (iniciais do nome) com menu suspenso: Meu perfil e Sair. É um "disclosure" (botão que
 * mostra e esconde um painel), não um role="menu": os itens são links e um botão comuns, na ordem
 * do Tab. Fecha ao clicar fora, ao apertar Esc (devolvendo o foco ao avatar), ao tirar o foco do
 * menu e ao trocar de página. Só é desenhado para quem está logado.
 */
const userStore = useUserStore()
const route = useRoute()

const open = ref(false)
const wrapper = ref<HTMLElement | null>(null)
const trigger = ref<HTMLButtonElement | null>(null)

// Sem nome carregado (token salvo mas usuário ainda não buscado, ou API fora do ar) as iniciais
// ficam vazias e o avatar mostra um ícone neutro em vez de um caractere sem sentido.
const initials = computed(() => getInitials(userStore.userName))
const label = computed(() => (userStore.userName ? `Menu da conta de ${userStore.userName}` : 'Menu da conta'))

onClickOutside(wrapper, () => {
  open.value = false
})

onKeyStroke('Escape', () => {
  if (!open.value) return
  open.value = false
  trigger.value?.focus()
})

watch(
  () => route.fullPath,
  () => {
    open.value = false
  }
)

// Tab para fora do menu fecha. Clicar numa área sem botão dentro do painel também tira o foco
// (relatedTarget nulo), e isso NÃO deve fechar: por isso só vale quando o foco foi para outro elemento.
function onFocusOut(event: FocusEvent) {
  const next = event.relatedTarget as Node | null
  if (next && !wrapper.value?.contains(next)) open.value = false
}

async function handleLogout() {
  open.value = false
  userStore.logout()
  await navigateTo('/')
}
</script>

<template>
  <div v-if="userStore.isAuthenticated" ref="wrapper" class="relative" @focusout="onFocusOut">
    <button
      ref="trigger"
      type="button"
      class="grid h-11 w-11 place-items-center rounded-full bg-brand text-[0.9rem] font-extrabold text-on-brand transition-shadow hover:shadow-[0_0_0_3px_rgba(0,230,118,0.25)]"
      :aria-expanded="open"
      aria-controls="menu-conta"
      :aria-label="label"
      @click="open = !open"
    >
      <template v-if="initials">{{ initials }}</template>
      <svg v-else aria-hidden="true" viewBox="0 0 24 24" class="h-5 w-5 fill-current">
        <path d="M12 12a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9Zm0 2.25c-4.1 0-7.5 2.2-7.5 4.9V21h15v-1.85c0-2.7-3.4-4.9-7.5-4.9Z" />
      </svg>
    </button>

    <Transition
      enter-active-class="transition duration-150 ease-out motion-reduce:transition-none"
      enter-from-class="-translate-y-1 scale-95 opacity-0"
      enter-to-class="translate-y-0 scale-100 opacity-100"
      leave-active-class="transition duration-100 ease-in motion-reduce:transition-none"
      leave-from-class="translate-y-0 scale-100 opacity-100"
      leave-to-class="-translate-y-1 scale-95 opacity-0"
    >
      <div
        v-show="open"
        id="menu-conta"
        class="absolute right-0 top-full z-50 mt-3 w-64 max-w-[calc(100vw-2.5rem)] origin-top-right rounded-[18px] border border-line bg-card-bg p-2 shadow-xl"
      >
        <div v-if="userStore.userName" class="border-b border-line px-3 pb-3 pt-2">
          <p class="truncate text-sm font-bold text-white">{{ userStore.userName }}</p>
          <p v-if="userStore.user?.email" class="truncate text-xs text-muted">{{ userStore.user.email }}</p>
        </div>
        <!-- Fecha ao clicar mesmo que a rota não mude (já estando em /perfil nada navega) -->
        <NuxtLink
          to="/perfil"
          class="mt-1 flex min-h-[44px] items-center rounded-xl px-3 text-sm text-ink transition-colors hover:bg-site-bg hover:text-brand hover:no-underline"
          @click="open = false"
        >
          Meu perfil
        </NuxtLink>
        <button
          type="button"
          class="flex min-h-[44px] w-full items-center rounded-xl px-3 text-left text-sm text-ink transition-colors hover:bg-site-bg hover:text-brand"
          @click="handleLogout"
        >
          Sair
        </button>
      </div>
    </Transition>
  </div>
</template>