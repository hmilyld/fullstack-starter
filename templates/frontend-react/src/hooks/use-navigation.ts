import * as React from "react"

import { getNavigation } from "@/api/menu"
import type { NavigationGroup } from "@/types/menu"

const NAVIGATION_REFRESH_EVENT = "navigation-refresh"

let cache: NavigationGroup[] | null = null
let inflight: Promise<NavigationGroup[]> | null = null
// 每次 reset 递增；更早发出的请求即使后到也不能再写缓存
let generation = 0

async function loadNavigation(force = false): Promise<NavigationGroup[]> {
  if (!force && cache) return cache
  if (inflight) return inflight

  const current = ++generation
  inflight = getNavigation()
    .then((response) => {
      const data = response.code === 0 ? response.data : []
      if (current !== generation) return cache ?? []
      cache = data
      return data
    })
    .catch(() => cache ?? [])
    .finally(() => {
      if (current === generation) inflight = null
    })

  return inflight
}

/** 退出登录时清空导航缓存，避免下一位用户看到上一位用户的菜单 */
export function resetNavigation() {
  generation += 1
  cache = null
  inflight = null
}

/** 侧边栏与命令面板共用同一份导航数据，避免重复请求 */
export function useNavigation() {
  const [groups, setGroups] = React.useState<NavigationGroup[]>(cache ?? [])
  const [loading, setLoading] = React.useState(cache === null)

  React.useEffect(() => {
    let cancelled = false

    async function run(force: boolean) {
      const data = await loadNavigation(force)
      if (cancelled) return
      setGroups(data)
      setLoading(false)
    }

    void run(cache === null)
    const onRefresh = () => void run(true)
    window.addEventListener(NAVIGATION_REFRESH_EVENT, onRefresh)
    return () => {
      cancelled = true
      window.removeEventListener(NAVIGATION_REFRESH_EVENT, onRefresh)
    }
  }, [])

  return { groups, loading }
}

export { NAVIGATION_REFRESH_EVENT }
