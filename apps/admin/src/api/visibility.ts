import { ref } from 'vue'
import { normalizeVisibility, isVisible, categoryVisible, pathVisible, type Visibility } from '@jinbiao/shared'
import { request } from './request'
export const visibility = ref<Visibility>(normalizeVisibility(undefined))
export const enabled = (key: string) => isVisible(visibility.value, key)
export const categoryEnabled = (category: string, type?: string) => categoryVisible(visibility.value, category, type)
export const pathEnabled = (path: string) => pathVisible(visibility.value, path)
export async function loadVisibility() { visibility.value = normalizeVisibility(await request<Visibility>('/admin/visibility')) }
