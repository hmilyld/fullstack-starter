import { readonly, ref } from "vue"

import { getNavigation } from "@/api/menu"
import type { NavigationGroup } from "@/types/menu"

const NAVIGATION_REFRESH_EVENT = "navigation-refresh"

const groups = ref<NavigationGroup[]>([])
const loaded = ref(false)
let inflight: Promise<void> | null = null
// 每次 reset 递增；更早发出的请求即使后到也不能再写状态
let generation = 0

async function load(force = false): Promise<void> {
  if (inflight) return inflight
  if (loaded.value && !force) return

  const current = ++generation
  inflight = getNavigation()
    .then((response) => {
      if (current !== generation) return
      if (response.code === 0) groups.value = response.data
      loaded.value = true
    })
    .catch(() => {
      // 导航不是关键路径，失败时保留上一次结果
    })
    .finally(() => {
      if (current === generation) inflight = null
    })

  return inflight
}

/** 退出登录时清空导航缓存，避免下一位用户看到上一位用户的菜单 */
export function resetNavigation() {
  generation += 1
  groups.value = []
  loaded.value = false
  inflight = null
}

/** 侧边栏与命令面板共用的导航数据 */
export function useNavigation() {
  return {
    groups: readonly(groups),
    loaded: readonly(loaded),
    load,
  }
}

export function onNavigationRefresh(handler: () => void) {
  window.addEventListener(NAVIGATION_REFRESH_EVENT, handler)
  return () => window.removeEventListener(NAVIGATION_REFRESH_EVENT, handler)
}

export { NAVIGATION_REFRESH_EVENT }
