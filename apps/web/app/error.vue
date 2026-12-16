<script setup lang="ts">
defineProps<{ error: { statusCode: number; statusMessage?: string; message?: string } }>()
</script>
<template><main class="error-page container"><SiteIcon name="file" :size="48" /><strong>{{ error.statusCode }}</strong><h1>{{ error.statusCode === 404 ? '页面不存在或内容尚未发布' : '页面暂时无法访问' }}</h1><p>{{ error.statusCode === 404 ? '请检查链接是否正确，或返回首页查阅其他信息。' : '请稍后重试，或返回首页继续浏览。' }}</p><a class="button-primary" href="/">返回首页<SiteIcon name="arrow" :size="17" /></a></main></template>
