<script setup lang="ts">
import { ref } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { jsonRequest } from '../api/request'
import type { AdminSession } from '@jinbiao/shared'
import { setSession } from '../api/session'
const router = useRouter()
const route = useRoute()
const username = ref('admin')
const password = ref('')
const loading = ref(false)
const error = ref('')
async function submit() {
  loading.value = true; error.value = ''
  try {
    const user = await jsonRequest<AdminSession>('/auth/login', 'POST', { username: username.value, password: password.value })
    setSession(user)
    const target = String(route.query.redirect || '/dashboard')
    await router.replace(target.startsWith('/') && !target.startsWith('//') && !target.startsWith('/login') ? target : '/dashboard')
  } catch (e) { error.value = (e as Error).message }
  finally { loading.value = false }
}
</script>
<template><main class="login-page"><form class="login-form" @submit.prevent="submit"><h1>内容管理后台</h1><p class="muted">登录后管理企业资讯与招标采购信息</p><div v-if="error" class="error-banner" role="alert">{{ error }}</div><label for="username">用户名</label><input id="username" v-model="username" required autocomplete="username" maxlength="100"><label for="password">密码</label><input id="password" v-model="password" type="password" required autocomplete="current-password" maxlength="200"><button class="primary-button" type="submit" :disabled="loading">{{ loading ? '正在登录…' : '登录' }}</button></form></main></template>
