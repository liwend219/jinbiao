<script setup lang="ts">
const { settings } = await usePortal()
useSeoMeta({ title: () => `最新消息 · ${settings.value.siteName}` })
</script>
<template><ContentList title="最新消息" category="updates" /></template>
