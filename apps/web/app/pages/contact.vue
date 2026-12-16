<script setup lang="ts">
const { getArticles, settings, enabled } = await usePortal()
const contacts = computed(() => getArticles('contact'))
const contactItems = computed(() => [ { key: 'phone', icon: 'phone', title: '联系电话' }, { key: 'email', icon: 'mail', title: '联系邮箱' }, { key: 'address', icon: 'pin', title: '办公地址' }, { key: 'hours', icon: 'clock', title: '办公时间' } ].filter(item => enabled(`contact.${item.key}`)))
useSeoMeta({ title: () => `联系我们 · ${settings.value.siteName}` })
</script>
<template><PageFrame title="联系我们"><section class="static-page surface"><header class="page-heading"><h1>联系我们</h1><p>欢迎咨询，期待与您沟通。</p></header><p v-if="!contacts.length" class="empty-inline">联系信息尚未发布。</p><section v-for="contact in contacts" :key="contact.id" class="published-section"><h2 v-if="contact.title">{{ contact.title }}</h2><div class="contact-list"><div v-for="item in contactItems" :key="item.key"><span class="contact-icon"><SiteIcon :name="item.icon" :size="25" /></span><div><h2>{{ item.title }}</h2><strong>{{ contact.fields[item.key] || '待发布' }}</strong></div></div></div><img v-if="contact.image" class="about-cover" :src="contact.image" :alt="contact.title"><p v-if="contact.body" class="contact-note preserve-lines">{{ contact.body }}</p><PublishedFiles :files="contact.attachments" /></section></section></PageFrame></template>
