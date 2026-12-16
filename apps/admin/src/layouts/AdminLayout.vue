<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { tenderTypes, tenderHref, isTenderType } from '@jinbiao/shared'
import { ElMessage } from 'element-plus'
import { useRouter } from 'vue-router'
import { categoryEnabled, enabled } from '../api/visibility'
import { cmsSections } from '@jinbiao/shared'
import { managementModules } from '../router'
import { currentUser, currentRole, setSession } from '../api/session'
import { jsonRequest } from '../api/request'
const visibleModules = computed(() => managementModules.filter(item => !cmsSections.some(section => section.key === item.path) || categoryEnabled(item.path)))
const visibleTenderTypes = computed(() => tenderTypes.filter(type => enabled(`tender.${type}`)))
const router = useRouter()
const route = useRoute()
const menuActive = computed(() => route.path.startsWith('/tenders') && isTenderType(route.query.type) ? tenderHref(route.query.type) : `/${route.path.split('/')[1]}`)
async function logout() { try { await jsonRequest('/auth/logout', 'POST', {}); setSession(null); await router.push('/login') } catch (error) { ElMessage.error((error as Error).message || '退出失败，请重试') } }
</script>
<template><div class="admin-shell"><aside class="sidebar"><RouterLink class="brand" to="/dashboard">内容管理后台</RouterLink><nav aria-label="后台导航"><el-menu router :default-active="menuActive" :default-openeds="['/tenders']"><el-menu-item index="/dashboard">工作台</el-menu-item><template v-for="item in visibleModules" :key="item.path"><el-sub-menu v-if="item.path === 'tenders'" index="/tenders"><template #title>{{ item.title }}</template><el-menu-item v-for="type in visibleTenderTypes" :key="type" :index="tenderHref(type)">{{ type }}</el-menu-item></el-sub-menu><el-menu-item v-else :index="`/${item.path}`">{{ item.title }}</el-menu-item></template><el-menu-item v-if="currentRole === 'super_admin'" index="/admins">管理员管理</el-menu-item></el-menu></nav></aside><div class="workspace"><header class="topbar"><span>{{ $route.meta.title }}</span><div class="header-actions"><span>{{ currentUser }} · {{ currentRole === 'super_admin' ? '最高管理员' : '二级管理员' }}</span><RouterLink class="text-button" to="/password">修改密码</RouterLink><button type="button" class="text-button" @click="logout">退出登录</button></div></header><main class="page-content"><RouterView :key="$route.path" /></main></div></div></template>
