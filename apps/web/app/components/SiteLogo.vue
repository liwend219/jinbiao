<script setup lang="ts">
const props = defineProps<{ source?: string }>()
const failedSource = ref('')
const imageSource = computed(() => props.source?.trim() || '')
watch(() => props.source, () => { failedSource.value = '' })
</script>
<template><img v-if="imageSource && failedSource !== imageSource" :src="imageSource" alt="" width="1254" height="1254" @error="failedSource = imageSource"></template>
