<script setup lang="ts">
import { siteNavigation } from '@jinbiao/shared'
defineProps<{ mobileOpen: boolean }>()
const emit = defineEmits<{ navigate: [] }>()
const { pathEnabled } = await usePortal()
const navigation = computed(() => siteNavigation.filter(item => pathEnabled(item.path)).map(item => ({ ...item, children: item.children?.filter(child => pathEnabled(child.path)) })))
const route = useRoute()
const expanded = ref(false)
const groups = ref<HTMLElement[]>([])
const group = computed(() => groups.value[0])
const triggers = ref<HTMLButtonElement[]>([])
const trigger = computed(() => triggers.value[0])
const dropdowns = ref<HTMLUListElement[]>([])
const dropdown = computed(() => dropdowns.value[0])
watch(() => route.fullPath, () => { expanded.value = false })
function desktopPointer() { return window.matchMedia('(min-width: 721px) and (hover: hover)').matches }
function enter() { if (desktopPointer()) expanded.value = true }
function leave() { if (desktopPointer() && !group.value?.contains(document.activeElement)) expanded.value = false }
function toggle() { expanded.value = desktopPointer() ? true : !expanded.value }
function blur(event: FocusEvent) { if (!group.value?.contains(event.relatedTarget as Node | null)) expanded.value = false }
async function openKeyboard() { expanded.value = true; await nextTick(); dropdown.value?.querySelector('a')?.focus() }
function escape() { expanded.value = false; trigger.value?.focus() }
function active(path: string) { return path === '/' ? route.path === '/' : route.path.startsWith(path) }
</script>
<template>
  <nav id="primary-navigation" class="navigation" :class="{ 'is-open': mobileOpen }" aria-label="主导航" :style="{ '--nav-columns': navigation.length }">
    <template v-for="item in navigation" :key="item.path">
      <div v-if="item.children?.length" ref="groups" class="nav-group" :class="{ 'is-expanded': expanded, 'is-active': active(item.path) }" @mouseenter="enter" @mouseleave="leave" @focusout="blur" @keydown.esc.stop.prevent="escape">
        <div class="nav-parent"><NuxtLink :to="item.path" @click="emit('navigate')" @keydown.down.prevent="openKeyboard">{{ item.title }}</NuxtLink><button ref="triggers" class="nav-submenu-toggle" type="button" aria-label="展开招标信息子菜单" :aria-expanded="expanded" aria-controls="tender-nav-submenu" @click="toggle" @keydown.down.prevent="openKeyboard"><SiteIcon name="chevron" :size="14" /></button></div>
        <ul v-show="expanded" id="tender-nav-submenu" ref="dropdowns" class="nav-dropdown">
          <li v-for="child in item.children" :key="child.path"><NuxtLink :to="child.path" :class="{ selected: route.path.startsWith('/tenders') && route.query.type === child.title }" @click="expanded = false; emit('navigate')">{{ child.title }}</NuxtLink></li>
        </ul>
      </div>
      <NuxtLink v-else :to="item.path" :class="{ 'is-active': active(item.path) }" @click="emit('navigate')">{{ item.title }}</NuxtLink>
    </template>
  </nav>
</template>
