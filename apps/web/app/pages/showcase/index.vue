<script setup lang="ts">
const { settings } = await usePortal()
useSeoMeta({ title: () => `企业风采 · ${settings.value.siteName}` })
</script>
<template><ContentList title="企业风采" category="showcase" /></template>
