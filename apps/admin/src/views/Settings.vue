<script setup lang="ts">
import { computed, reactive, onMounted, ref } from 'vue'
import { type SiteSettings } from '@jinbiao/shared'
import { request, jsonRequest, publicUrl } from '../api/request'
import { enabled } from '../api/visibility'
import { ElMessage } from 'element-plus'
const form = reactive<SiteSettings>({ siteName: '', description: '', registration: '', logo: '' })
const loading = ref(true)
const loaded = ref(false)
const saving = ref(false)
const uploading = ref(false)
const error = ref('')
const logoPreview = computed(() => form.logo ? publicUrl(form.logo, true) : '')
async function load() {
  loading.value = true; error.value = ''
  try { Object.assign(form, { logo: '' }, await request<SiteSettings>('/admin/settings')); loaded.value = true }
  catch (e) { error.value = (e as Error).message }
  finally { loading.value = false }
}
onMounted(load)
async function uploadLogo(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  if (file.size > 8 * 1024 * 1024) { ElMessage.error('Logo 图片不能超过 8MB'); input.value = ''; return }
  uploading.value = true; error.value = ''
  try {
    const uploaded = await request<{ url: string; mime: string }>('/admin/uploads', { method: 'POST', headers: { 'Content-Type': 'application/octet-stream', 'X-File-Name': encodeURIComponent(file.name) }, body: file })
    if (!uploaded.mime.startsWith('image/')) throw new Error('Logo 只能使用图片')
    form.logo = uploaded.url
    ElMessage.success('Logo 已上传，保存设置后生效')
  } catch (e) { error.value = (e as Error).message; ElMessage.error(error.value) }
  finally { uploading.value = false; input.value = '' }
}
async function save() {
  saving.value = true; error.value = ''
  try { Object.assign(form, await jsonRequest<SiteSettings>('/admin/settings', 'PUT', form)); ElMessage.success('网站设置已更新') }
  catch (e) { error.value = (e as Error).message }
  finally { saving.value = false }
}
</script>
<template>
  <section>
    <div class="page-title"><div><h1>网站设置</h1><p class="muted">保存后官网 Logo、名称、页脚说明和备案信息同步更新。</p></div></div>
    <div v-if="error" role="alert" class="error-banner">{{ error }}<button v-if="!loaded" type="button" class="text-button" @click="load">重新加载</button></div>
    <p v-if="loading" role="status">正在加载…</p>
    <form v-else-if="loaded" class="admin-panel editor-form" @submit.prevent="save">
      <p v-if="!['logo', 'siteName', 'description', 'registration'].some(key => enabled(`site.${key}`))" class="muted">网站设置字段均已关闭，无需填写。可前往 <RouterLink to="/visibility">显示开关</RouterLink> 重新开启。</p><div class="form-grid">
        <div v-if="enabled('site.logo')" class="full-field">
          <label for="site-logo-upload">网站 Logo</label>
          <div class="site-logo-preview"><img v-if="logoPreview" :src="logoPreview" alt="网站 Logo 预览"><span class="muted">{{ form.logo ? '自定义 Logo' : '未配置，官网不显示 Logo' }}</span></div>
          <input id="site-logo-upload" type="file" accept="image/png,image/jpeg,image/gif,image/webp" :disabled="uploading || saving" @change="uploadLogo">
          <small>支持 PNG、JPEG、GIF、WebP，单张不超过 8MB。配置后官网页眉和页脚显示 Logo；默认不配置。</small>
          <button v-if="form.logo" class="text-button" type="button" :disabled="uploading || saving" @click="form.logo = ''">移除 Logo</button>
          <small>上传或移除后，点击「保存设置」生效；未配置时不显示 Logo。</small>
        </div>
        <label v-if="enabled('site.siteName')" class="full-field">网站名称<input v-model="form.siteName" required maxlength="60"></label>
        <label v-if="enabled('site.description')" class="full-field">网站说明<input v-model="form.description" maxlength="180"></label>
        <label v-if="enabled('site.registration')" class="full-field">备案信息<input v-model="form.registration" maxlength="100"></label>
      </div>
      <div class="editor-actions"><span v-if="uploading" role="status" class="muted">正在上传 Logo…</span><button class="primary-button" :disabled="saving || uploading" type="submit">{{ saving ? '正在保存…' : '保存设置' }}</button></div>
    </form>
  </section>
</template>
