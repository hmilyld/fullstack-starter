import * as React from "react"
import {
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
} from "@dnd-kit/core"
import { arrayMove, sortableKeyboardCoordinates } from "@dnd-kit/sortable"
import { useTranslation } from "react-i18next"

import { saveMenuLayout } from "@/api/menu"
import { NAVIGATION_REFRESH_EVENT } from "@/hooks/use-navigation"
import { applyDragEnd, normalize } from "@/lib/menu-drag"
import type { DragData } from "@/lib/menu-tree"
import { appToast } from "@/lib/toast"
import type { MenuConfig } from "@/types/menu"

type Options = {
  config: MenuConfig | null
  setConfig: React.Dispatch<React.SetStateAction<MenuConfig | null>>
  load: () => Promise<boolean>
  canReorder: boolean
  search: string
}

/**
 * 菜单布局的拖拽与保存。
 *
 * 一次只允许一个写操作：`busyRef` 同步防重入，`saving` 驱动禁用态。
 * 拖拽、排序按钮与弹窗提交共用这对状态，避免并发写布局。
 */
export function useMenuLayout({
  config,
  setConfig,
  load,
  canReorder,
  search,
}: Options) {
  const { t } = useTranslation()
  const [saving, setSaving] = React.useState(false)
  const busyRef = React.useRef(false)
  const reorderEnabled = canReorder && !search.trim() && !saving

  const runExclusive = React.useCallback(
    async (task: () => Promise<void>): Promise<boolean> => {
      if (busyRef.current) return false
      busyRef.current = true
      setSaving(true)
      try {
        await task()
        return true
      } finally {
        busyRef.current = false
        setSaving(false)
      }
    },
    []
  )

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 200, tolerance: 8 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  )

  const collisionDetection = React.useCallback<CollisionDetection>((args) => {
    const activeType = args.active.data.current?.type
    const droppableContainers = args.droppableContainers.filter((container) => {
      const type = container.data.current?.type
      return activeType === "group"
        ? type === "group"
        : type === "item" || type === "group-drop"
    })
    return closestCenter({ ...args, droppableContainers })
  }, [])

  async function persistLayout(next: MenuConfig) {
    if (!canReorder) return
    await runExclusive(async () => {
      const response = await saveMenuLayout({
        version: next.version,
        groups: next.groups.map((group) => ({
          id: group.id,
          sortOrder: group.sortOrder,
          items: group.items.map((item) => ({
            permissionCode: item.permissionCode,
            sortOrder: item.sortOrder,
          })),
        })),
      })
      if (response.code !== 0) {
        appToast.error(response.message || t("menuPage.toasts.saveFailed"))
        await load()
        return
      }
      setConfig((current) =>
        current ? { ...current, version: response.data.version } : current
      )
      window.dispatchEvent(new Event(NAVIGATION_REFRESH_EVENT))
    })
  }

  function moveGroup(groupId: string, direction: -1 | 1) {
    if (!config || !reorderEnabled || busyRef.current) return
    const index = config.groups.findIndex((group) => group.id === groupId)
    const target = index + direction
    if (index < 0 || target < 0 || target >= config.groups.length) return
    const next = normalize({
      ...config,
      groups: arrayMove(config.groups, index, target),
    })
    setConfig(next)
    void persistLayout(next)
  }

  function moveItem(
    groupId: string,
    permissionCode: string,
    direction: -1 | 1
  ) {
    if (!config || !reorderEnabled || busyRef.current) return
    const group = config.groups.find((item) => item.id === groupId)
    if (!group) return
    const index = group.items.findIndex(
      (item) => item.permissionCode === permissionCode
    )
    const target = index + direction
    if (index < 0 || target < 0 || target >= group.items.length) return
    const next = normalize({
      ...config,
      groups: config.groups.map((item) =>
        item.id === groupId
          ? { ...item, items: arrayMove(item.items, index, target) }
          : item
      ),
    })
    setConfig(next)
    void persistLayout(next)
  }

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event
    if (!over || !config || !reorderEnabled || busyRef.current) return
    const activeData = active.data.current as DragData | undefined
    const overData = over.data.current as DragData | undefined
    if (!activeData || !overData) return
    const next = applyDragEnd(config, activeData, overData)
    if (next === config) return
    setConfig(next)
    void persistLayout(next)
  }

  return {
    saving,
    busyRef,
    reorderEnabled,
    sensors,
    collisionDetection,
    runExclusive,
    moveGroup,
    moveItem,
    handleDragEnd,
  }
}
