<script setup lang="ts">
const route = useRoute()
await navigateTo({ path: `/tenders/${encodeURIComponent(String(route.params.id))}`, query: route.query }, { redirectCode: 301 })
</script>
<template><div /></template>
