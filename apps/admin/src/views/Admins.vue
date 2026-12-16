<script setup lang="ts">
import { ref, onMounted } from 'vue'
import type { AdminAccount } from '@jinbiao/shared'
import { ElMessage, ElMessageBox } from 'element-plus'
import { request, jsonRequest } from '../api/request'
const users = ref<AdminAccount[]>([])
const loading = ref(true)
const saving = ref(false)
const deleting = ref('')
const loadError = ref('')
const formError = ref('')
const username = ref('')
const password = ref('')
const confirmPassword = ref('')
async function load() {
  loading.value = true; loadError.value = ''
  try { users.value = await request<AdminAccount[]>('/admin/users') }
  catch (error) { loadError.value = (error as Error).message }
  finally { loading.value = false }
}
onMounted(load)
async function create() {
  if (saving.value) return
  formError.value = ''
  if (password.value !== confirmPassword.value) { formError.value = '两次输入的密码不一致'; return }
  saving.value = true
  try {
    const user = await jsonRequest<AdminAccount>('/admin/users', 'POST', { username: username.value, password: password.value, confirmPassword: confirmPassword.value })
    users.value = [...users.value, user]
    username.value = ''; password.value = ''; confirmPassword.value = ''
    ElMessage.success('二级管理员已添加，请将账号和密码告知本人')
  } catch (error) { formError.value = (error as Error).message }
  finally { saving.value = false }
}
async function remove(user: AdminAccount) {
  try {
    await ElMessageBox.confirm(`确认删除「${user.username}」？删除后该账号会立即退出登录，已编辑和发布的内容会保留。`, '删除二级管理员', { type: 'warning', confirmButtonText: '确认删除', cancelButtonText: '取消' })
  } catch { return }
  deleting.value = user.id
  try {
    await jsonRequest(`/admin/users/${encodeURIComponent(user.id)}`, 'DELETE', {})
    users.value = users.value.filter(item => item.id !== user.id)
    ElMessage.success('管理员已删除，该账号的登录会话已失效')
  } catch (error) { ElMessage.error((error as Error).message) }
  finally { deleting.value = '' }
}
</script>
<template>
  <section>
    <div class="page-title"><div><h1>管理员管理</h1><p class="muted">最高管理员可添加和删除二级管理员；二级管理员可使用现有后台功能并修改本人密码。</p></div></div>
    <form class="admin-panel editor-form password-form account-create" @submit.prevent="create">
      <h2>添加二级管理员</h2>
      <div v-if="formError" class="error-banner" role="alert">{{ formError }}</div>
      <div class="form-grid">
        <label class="full-field" for="admin-username">用户名<input id="admin-username" v-model="username" autocomplete="off" required minlength="3" maxlength="50" pattern="[a-zA-Z0-9_][a-zA-Z0-9_.\-]{2,49}" aria-describedby="username-help" :disabled="saving"><small id="username-help">3 至 50 位英文字母、数字、下划线、点或短横线，不区分大小写，首位不能为点或短横线。</small></label>
        <label class="full-field" for="admin-password">初始密码<input id="admin-password" v-model="password" type="password" autocomplete="new-password" required minlength="12" maxlength="200" aria-describedby="admin-password-help" :disabled="saving"><small id="admin-password-help">12 至 200 个字符，由你分配。管理员登录后可修改本人密码。</small></label>
        <label class="full-field" for="admin-confirm-password">确认初始密码<input id="admin-confirm-password" v-model="confirmPassword" type="password" autocomplete="new-password" required maxlength="200" :disabled="saving"></label>
      </div>
      <div class="editor-actions"><button class="primary-button" type="submit" :disabled="saving">{{ saving ? '正在添加…' : '添加二级管理员' }}</button></div>
    </form>
    <div class="admin-panel">
      <div class="page-title"><h2>管理员账号</h2><button class="secondary-button" type="button" :disabled="loading" @click="load">刷新</button></div>
      <div v-if="loadError" class="error-banner" role="alert">{{ loadError }}</div>
      <p v-if="loading" role="status">正在加载管理员…</p>
      <div v-else class="table-scroll"><table class="data-table"><thead><tr><th scope="col">用户名</th><th scope="col">权限级别</th><th scope="col">创建时间</th><th scope="col">操作</th></tr></thead><tbody><tr v-for="user in users" :key="user.id"><td>{{ user.username }}</td><td>{{ user.role === 'super_admin' ? '最高管理员' : '二级管理员' }}</td><td>{{ new Date(user.createdAt).toLocaleString('zh-CN', { hour12: false }) }}</td><td><button v-if="user.role === 'admin'" class="text-button danger-text" type="button" :disabled="!!deleting" :aria-label="`删除管理员 ${user.username}`" @click="remove(user)">{{ deleting === user.id ? '正在删除…' : '删除' }}</button><span v-else class="muted">不可删除</span></td></tr></tbody></table></div>
    </div>
  </section>
</template>
