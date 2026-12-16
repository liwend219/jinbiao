<script setup lang="ts">
const { settings } = await usePortal()
useSeoMeta({ title: () => `公司动态 · ${settings.value.siteName}` })
</script>
<template><ContentList title="公司动态" category="company-news" /></template>
