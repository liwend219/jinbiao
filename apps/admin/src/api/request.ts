const apiBase = (import.meta.env.VITE_API_BASE || '/api').replace(/\/$/, '')
export class ApiError extends Error {
  constructor(message: string, public status: number) { super(message) }
}
export async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  if (!path.startsWith('/') || path.startsWith('//')) throw new Error('接口路径必须以单个 / 开头')
  const headers = new Headers(options.headers)
  if (options.body && typeof options.body === 'string') headers.set('Content-Type', 'application/json')
  const response = await fetch(`${apiBase}${path}`, { ...options, headers, credentials: 'same-origin', signal: options.signal ?? AbortSignal.timeout(15000) })
  if (!response.ok) {
    const data = await response.json().catch(() => ({}))
    if (response.status === 401 && !path.startsWith('/auth/')) window.dispatchEvent(new Event('session-expired'))
    throw new ApiError(data.message || data.statusMessage || `请求失败（${response.status}）`, response.status)
  }
  return response.status === 204 ? undefined as T : response.json()
}
export const jsonRequest = <T>(path: string, method: string, body: unknown) => request<T>(path, { method, body: JSON.stringify(body) })
export const publicUrl = (url: string, preview = false) => `${url.startsWith('/api/') ? apiBase + url.slice(4) : url}${preview && url.startsWith('/api/media/') ? '?preview=1' : ''}`
