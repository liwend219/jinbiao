<script setup lang="ts">
const { settings } = await usePortal()
useSeoMeta({ title: () => `政策法规 · ${settings.value.siteName}` })
</script>
<template><ContentList title="政策法规" category="policies" /></template>
