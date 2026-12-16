import { ref } from 'vue'
import type { AdminSession, AdminRole } from '@jinbiao/shared'
import { request } from './request'
export const currentUser = ref<string | null>(null)
export const currentRole = ref<AdminRole | null>(null)
export function setSession(user: AdminSession | null) {
  currentUser.value = user?.username || null
  currentRole.value = user?.role || null
}
export async function checkSession() {
  try { setSession(await request<AdminSession>('/auth/session')); return true }
  catch { setSession(null); return false }
}
