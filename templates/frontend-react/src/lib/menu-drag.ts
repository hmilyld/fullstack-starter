import { arrayMove } from "@dnd-kit/sortable"

import type { DragData } from "@/lib/menu-tree"
import type { MenuConfig } from "@/types/menu"

/** 深拷贝到可编辑的布局副本，拖拽过程中不改动原始数据 */
export function cloneConfig(config: MenuConfig): MenuConfig {
  return {
    version: config.version,
    groups: config.groups.map((group) => ({
      ...group,
      items: group.items.map((item) => ({
        ...item,
        operations: item.operations.map((operation) => ({ ...operation })),
      })),
    })),
  }
}

/** 拖拽后重新编号分组/菜单的 sortOrder 与 groupId，保存时后端按此落库 */
export function normalize(config: MenuConfig): MenuConfig {
  return {
    ...config,
    groups: config.groups.map((group, groupIndex) => ({
      ...group,
      sortOrder: groupIndex + 1,
      items: group.items.map((item, itemIndex) => ({
        ...item,
        groupId: group.id,
        sortOrder: itemIndex + 1,
      })),
    })),
  }
}

/**
 * 把一次拖拽结果应用到布局上。
 * 分组只支持同级重排；菜单支持同组重排与跨组移动，拖到分组空白处时追加到末尾。
 */
export function applyDragEnd(
  current: MenuConfig,
  activeData: DragData,
  overData: DragData
): MenuConfig {
  if (activeData.type === "group" && overData.type === "group") {
    if (activeData.groupId === overData.groupId) return current
    const oldIndex = current.groups.findIndex(
      (group) => group.id === activeData.groupId
    )
    const newIndex = current.groups.findIndex(
      (group) => group.id === overData.groupId
    )
    if (oldIndex < 0 || newIndex < 0) return current
    return normalize({
      ...current,
      groups: arrayMove(current.groups, oldIndex, newIndex),
    })
  }

  if (activeData.type !== "item") return current
  if (overData.type !== "item" && overData.type !== "group-drop") return current

  const targetGroupId = overData.groupId
  const sourceGroup = current.groups.find(
    (group) => group.id === activeData.groupId
  )
  const targetGroup = current.groups.find((group) => group.id === targetGroupId)
  if (!sourceGroup || !targetGroup) return current

  const item = sourceGroup.items.find(
    (candidate) => candidate.permissionCode === activeData.permissionCode
  )
  if (!item) return current

  if (sourceGroup.id === targetGroup.id) {
    const oldIndex = sourceGroup.items.findIndex(
      (candidate) => candidate.permissionCode === activeData.permissionCode
    )
    const newIndex =
      overData.type === "item"
        ? sourceGroup.items.findIndex(
            (candidate) => candidate.permissionCode === overData.permissionCode
          )
        : sourceGroup.items.length - 1
    if (oldIndex < 0 || newIndex < 0 || oldIndex === newIndex) return current
    return normalize({
      ...current,
      groups: current.groups.map((group) =>
        group.id === sourceGroup.id
          ? { ...group, items: arrayMove(group.items, oldIndex, newIndex) }
          : group
      ),
    })
  }

  const targetIndex =
    overData.type === "item"
      ? targetGroup.items.findIndex(
          (candidate) => candidate.permissionCode === overData.permissionCode
        )
      : targetGroup.items.length

  return normalize({
    ...current,
    groups: current.groups.map((group) => {
      if (group.id === sourceGroup.id) {
        return {
          ...group,
          items: group.items.filter(
            (candidate) =>
              candidate.permissionCode !== activeData.permissionCode
          ),
        }
      }
      if (group.id === targetGroup.id) {
        const items = [...group.items]
        items.splice(targetIndex < 0 ? items.length : targetIndex, 0, item)
        return { ...group, items }
      }
      return group
    }),
  })
}
