<script setup lang="ts">
defineProps<{ title: string; to?: string; subtitle?: string }>()
</script>
<template><div class="section-heading"><div class="heading-group"><h2>{{ title }}</h2><span v-if="subtitle" class="heading-subtitle">{{ subtitle }}</span></div><NuxtLink v-if="to" :to="to" class="more-link">更多<SiteIcon name="chevron" :size="14" /></NuxtLink></div></template>
