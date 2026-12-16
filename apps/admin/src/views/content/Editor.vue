<script setup lang="ts">
import { computed, reactive, ref, onMounted, onBeforeUnmount } from 'vue'
import { useRoute, useRouter, onBeforeRouteLeave } from 'vue-router'
import { cmsSections, tenderTypes, isTenderType, tenderHref, type CmsContent, type Attachment } from '@jinbiao/shared'
import { enabled } from '../../api/visibility'
import { request, jsonRequest, publicUrl } from '../../api/request'
import { ElMessage, ElMessageBox } from 'element-plus'
const visibleTenderTypes = computed(() => tenderTypes.filter(type => enabled(`tender.${type}`)))
const route = useRoute()
const router = useRouter()
const category = String(route.meta.category) as CmsContent['category']
const categoryName = cmsSections.find(section => section.key === category)?.title
const id = ref(String(route.params.id || ''))
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai' }).format(new Date())
const form = reactive({ category, title: '', date: today, type: category === 'tenders' ? (isTenderType(route.query.type) ? route.query.type : visibleTenderTypes.value[0] || '招标公告') : categoryName || '', scope: '工程建设', summary: '', body: '', image: '', attachments: [] as Attachment[], fields: {} as Record<string, string>, sort: 0 })
const version = ref(0)
const currentStatus = ref('draft')
const formElement = ref<HTMLFormElement>()
const saving = ref(false)
const loading = ref(!!id.value)
const uploading = ref(false)
const error = ref('')
const baseline = ref(JSON.stringify(form))
const changed = computed(() => baseline.value !== JSON.stringify(form))
const infoFields = computed(() => (category === 'contact' ? [{ key: 'phone', title: '联系电话' }, { key: 'email', title: '联系邮箱' }, { key: 'address', title: '办公地址' }, { key: 'hours', title: '办公时间' }] : category === 'company' ? [{ key: 'name', title: '企业名称' }, { key: 'creditCode', title: '统一社会信用代码' }, { key: 'address', title: '注册地址' }, { key: 'businessScope', title: '经营范围' }] : []).filter(field => enabled(`${category}.${field.key}`)))
function assign(record: CmsContent) {
  for (const key of Object.keys(form)) (form as any)[key] = (record as any)[key]
  version.value = record.version; currentStatus.value = record.status; baseline.value = JSON.stringify(form)
}
async function load() { error.value = ''; loading.value = true; try { assign(await request<CmsContent>(`/admin/contents/${id.value}`)) } catch (e) { error.value = (e as Error).message } finally { loading.value = false } }
onMounted(() => { if (id.value) void load(); window.addEventListener('beforeunload', preventUnload) })
onBeforeUnmount(() => window.removeEventListener('beforeunload', preventUnload))
function preventUnload(event: BeforeUnloadEvent) { if (changed.value) { event.preventDefault(); event.returnValue = '' } }
onBeforeRouteLeave(async () => { if (!changed.value) return true; try { await ElMessageBox.confirm('当前修改尚未保存，确定离开？', '未保存的修改', { confirmButtonText: '离开', cancelButtonText: '继续编辑', type: 'warning' }); return true } catch { return false } })
async function save(publish: boolean) {
  if (publish) { try { await ElMessageBox.confirm('确认保存并发布当前内容？官网将展示此版本。', '发布内容', { confirmButtonText: '确认发布', cancelButtonText: '取消' }) } catch { return } }
  saving.value = true; error.value = ''
  try {
    const record = await jsonRequest<CmsContent>(id.value ? `/admin/contents/${id.value}` : '/admin/contents', id.value ? 'PUT' : 'POST', { ...form, version: version.value })
    id.value = record.id; assign(record)
    if (publish) assign(await jsonRequest<CmsContent>(`/admin/contents/${id.value}/publish`, 'POST', { version: version.value }))
    ElMessage.success(publish ? '已发布，官网刷新后可见' : '草稿已保存')
    await router.replace({ path: `/${category}/${id.value}/edit`, query: category === 'tenders' ? { type: form.type } : {} })
  } catch (e) { error.value = (e as Error).message; ElMessage.error(error.value) }
  finally { saving.value = false }
}
async function upload(event: Event, image: boolean) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  if (file.size > 8 * 1024 * 1024) { ElMessage.error('单个文件不能超过 8MB'); input.value = ''; return }
  uploading.value = true
  try {
    const uploaded = await request<Attachment & { mime: string }>('/admin/uploads', { method: 'POST', headers: { 'Content-Type': 'application/octet-stream', 'X-File-Name': encodeURIComponent(file.name) }, body: file })
    if (image) { if (!uploaded.mime.startsWith('image/')) throw new Error('封面只能使用图片'); form.image = uploaded.url }
    else { if (form.attachments.length >= 10) throw new Error('最多 10 个附件'); form.attachments.push(uploaded) }
    ElMessage.success('上传成功，保存并发布后访客可访问')
  } catch (e) { ElMessage.error((e as Error).message) }
  finally { uploading.value = false; input.value = '' }
}
</script>
<template><section><div class="page-title"><div><h1>{{ route.params.id ? '编辑' : '新增' }}{{ categoryName }}</h1><p class="muted">正文按段落编辑。保存草稿不会改变官网当前展示的版本。</p></div><RouterLink class="secondary-button" :to="category === 'tenders' && isTenderType(form.type) ? tenderHref(form.type) : `/${category}`">返回列表</RouterLink></div><p v-if="loading" role="status">正在加载内容…</p><div v-if="error" class="error-banner" role="alert">{{ error }}<button v-if="id && !version" class="text-button" @click="load">重试加载</button></div><form v-if="!loading && (!id || version)" ref="formElement" class="editor-form admin-panel" @submit.prevent="save(false)"><div class="form-grid"><label v-if="enabled('content.title')" class="full-field">标题<span class="required"> *</span><input v-model="form.title" required maxlength="180" placeholder="请输入内容标题"></label><label v-if="enabled('content.date')">发布日期<span class="required"> *</span><input v-model="form.date" type="date" required></label><label v-if="enabled('content.sort')">排序权重<input v-model.number="form.sort" type="number" min="-99999" max="99999" step="1"><small>数字越大越靠前，同权重按日期排序</small></label><label v-if="category === 'tenders'">公告类型<select v-model="form.type"><option v-for="type in visibleTenderTypes" :key="type" :value="type">{{ type }}</option></select></label><label v-else-if="enabled('content.type')">内容类型<input v-model="form.type" maxlength="30"></label><label v-if="category === 'tenders' && enabled('content.scope')">项目类别<select v-model="form.scope"><option>工程建设</option><option>货物采购</option><option>服务采购</option></select></label><label v-for="field in infoFields" :key="field.key">{{ field.title }}<input v-model="form.fields[field.key]" :type="field.key === 'email' ? 'email' : 'text'" maxlength="2000"></label><label v-if="enabled('content.summary')" class="full-field">摘要<textarea v-model="form.summary" rows="3" maxlength="600" placeholder="用于首页和列表的信息摘要"></textarea></label><div v-if="enabled('content.image')" class="full-field"><label for="cover-upload">封面 / 证书图片</label><div class="upload-area"><img v-if="form.image" class="editor-cover" :src="publicUrl(form.image, true)" alt="当前图片预览"><input id="cover-upload" type="file" accept="image/png,image/jpeg,image/gif,image/webp" :disabled="uploading" @change="upload($event, true)"><button v-if="form.image" class="text-button danger-text" type="button" @click="form.image = ''">移除图片</button></div><small>支持 PNG、JPEG、GIF、WebP，单个文件不超过 8MB；未发布图片仅管理员可预览。</small></div><label v-if="enabled('content.body')" class="full-field">正文<span class="required"> *</span><textarea v-model="form.body" required rows="16" maxlength="100000" placeholder="请输入正文，使用空行分隔段落"></textarea><small>以纯文本安全展示，保留换行，不执行 HTML 或脚本。</small></label><div v-if="enabled('content.attachments')" class="full-field"><label for="attachment-upload">附件</label><input id="attachment-upload" type="file" accept="application/pdf,image/png,image/jpeg,image/gif,image/webp" :disabled="uploading || form.attachments.length >= 10" @change="upload($event, false)"><small>最多 10 个 PDF 或图片附件，单个不超过 8MB。</small><ul class="attachment-list"><li v-for="(file, i) in form.attachments" :key="file.id"><a :href="publicUrl(file.url, true)" target="_blank" rel="noopener">{{ file.name }}</a><button type="button" class="text-button danger-text" @click="form.attachments.splice(i, 1)">移除</button></li></ul></div></div><div class="editor-actions"><span class="muted">{{ uploading ? '正在上传…' : changed ? '有未保存修改' : '修改已保存' }}{{ currentStatus === 'published' ? ' · 当前有线上版本' : '' }}</span><button class="secondary-button" type="submit" :disabled="saving || uploading">{{ saving ? '正在保存…' : '保存草稿' }}</button><button class="primary-button" type="button" :disabled="saving || uploading" @click="formElement?.reportValidity() && save(true)">保存并发布</button></div></form></section></template>
