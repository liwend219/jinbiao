<script setup lang="ts">
const route = useRoute()
await navigateTo({ path: '/tenders', query: { ...route.query, type: '中标结果公告' } }, { redirectCode: 301 })
</script>
<template><div /></template>
