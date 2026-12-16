<script setup lang="ts">
import { isTenderType } from '@jinbiao/shared'
const { settings } = await usePortal()
const route = useRoute()
const title = computed(() => isTenderType(route.query.type) ? route.query.type : '招标信息')
useSeoMeta({ title: () => `${title.value} · ${settings.value.siteName}` })
</script>
<template><ContentList :title="title" category="tenders" /></template>
