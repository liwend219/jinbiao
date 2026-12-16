// 预留请求入口；页面接入时使用 useAsyncData 管理 SSR、加载态与错误态。
export function useApi() {
  const config = useRuntimeConfig()
  return $fetch.create({ baseURL: config.public.apiBase, timeout: 15000 })
}
