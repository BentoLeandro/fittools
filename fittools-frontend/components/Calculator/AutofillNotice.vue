<script setup lang="ts">
/**
 * Aviso de que alguns campos vieram do perfil de saúde. Aparece só quando houve preenchimento
 * automático (some sozinho para visitantes). `role="status"` faz o leitor de tela avisar quando surge.
 */
defineProps<{ filled: string[] }>()
</script>

<template>
  <p
    v-if="filled.length > 0"
    role="status"
    class="mb-4 rounded-xl border border-brand/30 bg-brand/5 px-3.5 py-2.5 text-[0.85rem] text-muted"
  >
    Preenchemos {{ filled.length === 1 ? 'um campo' : 'alguns campos' }} com os dados do seu perfil. Você pode editar à vontade.
    <NuxtLink to="/perfil" class="font-bold text-brand">Editar perfil</NuxtLink>
  </p>
</template>