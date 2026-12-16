<script setup lang="ts">
const { settings } = await usePortal()
useSeoMeta({ title: () => `新闻公告 · ${settings.value.siteName}` })
</script>
<template><ContentList title="新闻公告" category="news" /></template>
