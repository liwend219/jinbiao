<script setup lang="ts">
import type { PortalArticle } from '@jinbiao/shared'
const { enabled } = await usePortal()
withDefaults(defineProps<{ items: PortalArticle[]; compact?: boolean; showType?: boolean }>(), { compact: false, showType: false })
</script>
<template>
  <ul class="article-rows" :class="{ compact }">
    <li v-for="item in items" :key="item.id">
      <NuxtLink :to="`/${item.category}/${item.id}`" class="article-row" :title="item.title">
        <span v-if="showType && enabled('content.type') && item.type" class="type-label" :class="{ amber: item.type === '答疑澄清' }">{{ item.type }}</span>
        <span v-else class="list-dot" />
        <span class="row-title">{{ item.title || '查看详情' }}</span>
        <time v-if="item.date" :datetime="item.date">{{ compact ? item.date.slice(5) : item.date }}</time>
      </NuxtLink>
    </li>
  </ul>
</template>
