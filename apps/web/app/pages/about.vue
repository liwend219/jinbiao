<script setup lang="ts">
const { getArticles, settings } = await usePortal()
const company = computed(() => getArticles('company'))
useSeoMeta({ title: () => `公司概况 · ${settings.value.siteName}` })
</script>
<template><PageFrame title="公司概况"><section class="static-page surface"><header class="page-heading"><h1>公司概况</h1><p>了解企业，建立信任。</p></header><p v-if="!company.length" class="empty-inline">公司介绍尚未发布。</p><section v-for="item in company" :key="item.id" class="published-section"><img v-if="item.image" class="about-cover" :src="item.image" :alt="item.title" width="1000" height="460"><div class="prose"><h2 v-if="item.title">{{ item.title }}</h2><p v-for="(paragraph, index) in item.paragraphs" :key="index" class="preserve-lines">{{ paragraph }}</p></div><PublishedFiles :files="item.attachments" /></section></section></PageFrame></template>
