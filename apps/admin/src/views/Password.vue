<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { ApiError, jsonRequest } from '../api/request'
import { currentUser, setSession } from '../api/session'
const router = useRouter()
const currentPassword = ref('')
const newPassword = ref('')
const confirmPassword = ref('')
const saving = ref(false)
const error = ref('')
async function submit() {
  if (saving.value) return
  error.value = ''
  if ([...newPassword.value].length < 12 || [...newPassword.value].length > 200) { error.value = '新密码须为 12 至 200 个字符'; return }
  if (newPassword.value !== confirmPassword.value) { error.value = '两次输入的新密码不一致'; return }
  saving.value = true
  try {
    await jsonRequest('/auth/password', 'POST', { currentPassword: currentPassword.value, newPassword: newPassword.value, confirmPassword: confirmPassword.value })
    currentPassword.value = ''; newPassword.value = ''; confirmPassword.value = ''
    setSession(null)
    ElMessage.success('密码已修改，请使用新密码重新登录')
    await router.replace('/login')
  } catch (e) {
    error.value = (e as Error).message
    if (e instanceof ApiError && e.status === 401) { setSession(null); await router.replace('/login') }
  } finally { saving.value = false }
}
</script>
<template>
  <section>
    <div class="page-title"><div><h1>修改密码</h1><p class="muted">修改后当前账号的所有设备都会退出登录，请使用新密码重新登录。</p></div></div>
    <form class="admin-panel editor-form password-form" @submit.prevent="submit">
      <div v-if="error" class="error-banner" role="alert">{{ error }}</div>
      <input class="sr-only" autocomplete="username" :value="currentUser || ''" aria-label="当前管理员" readonly>
      <div class="form-grid">
        <label class="full-field" for="current-password">当前密码<input id="current-password" v-model="currentPassword" type="password" autocomplete="current-password" required maxlength="200" :disabled="saving"></label>
        <label class="full-field" for="new-password">新密码<input id="new-password" v-model="newPassword" type="password" autocomplete="new-password" required maxlength="200" aria-describedby="password-help" :disabled="saving"><small id="password-help">12 至 200 个字符，可使用较长的密码短语。</small></label>
        <label class="full-field" for="confirm-password">确认新密码<input id="confirm-password" v-model="confirmPassword" type="password" autocomplete="new-password" required maxlength="200" :disabled="saving"></label>
      </div>
      <div class="editor-actions"><button class="primary-button" type="submit" :disabled="saving">{{ saving ? '正在修改…' : '修改密码并重新登录' }}</button></div>
    </form>
  </section>
</template>
