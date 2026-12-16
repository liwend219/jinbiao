<script setup lang="ts">
import type { Attachment } from '@jinbiao/shared'
defineProps<{ files: Attachment[] }>()
</script>
<template><section v-if="files.length" class="published-attachments"><h2>相关附件</h2><ul><li v-for="file in files" :key="file.id"><a :href="file.url" target="_blank" rel="noopener">{{ file.name }}</a></li></ul></section></template>
