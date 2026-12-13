import type { MenuConfig } from "#lib/types/menu.js"

export function cloneMenuConfig(config: MenuConfig): MenuConfig {
  return {
    version: config.version,
    groups: config.groups.map((group) => ({
      ...group,
      items: group.items.map((item) => ({ ...item })),
    })),
  }
}

export function normalizeMenuConfig(config: MenuConfig): MenuConfig {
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

export function arrayMove<T>(items: T[], from: number, to: number) {
  const next = [...items]
  const [moved] = next.splice(from, 1)
  next.splice(to, 0, moved)
  return next
}

export function moveMenuGroup(
  config: MenuConfig,
  groupId: string,
  direction: -1 | 1
) {
  const next = cloneMenuConfig(config)
  const index = next.groups.findIndex((group) => group.id === groupId)
  const target = index + direction
  if (index < 0 || target < 0 || target >= next.groups.length) {
    return normalizeMenuConfig(next)
  }
  return normalizeMenuConfig({
    ...next,
    groups: arrayMove(next.groups, index, target),
  })
}

export function moveMenuItem(
  config: MenuConfig,
  groupId: string,
  permissionCode: string,
  direction: -1 | 1
) {
  const next = cloneMenuConfig(config)
  const group = next.groups.find((item) => item.id === groupId)
  if (!group) return normalizeMenuConfig(next)

  const index = group.items.findIndex(
    (item) => item.permissionCode === permissionCode
  )
  const target = index + direction
  if (index < 0 || target < 0 || target >= group.items.length) {
    return normalizeMenuConfig(next)
  }

  return normalizeMenuConfig({
    ...next,
    groups: next.groups.map((item) =>
      item.id === groupId
        ? { ...item, items: arrayMove(item.items, index, target) }
        : item
    ),
  })
}

/**
 * 把菜单项拖到目标位置。
 *
 * 同组时目标下标在移除源项后会前移一位，因此 `from < to` 时要插到 `to - 1`；
 * 跨组或拖到分组空白处则直接插到 `to`。统一语义：落在目标项之前。
 */
export function applyItemDrop(
  config: MenuConfig,
  source: { groupId: string; permissionCode: string },
  targetGroupId: string,
  targetCode: string | null
): MenuConfig {
  const next = cloneMenuConfig(config)
  const sourceGroup = next.groups.find((group) => group.id === source.groupId)
  const targetGroup = next.groups.find((group) => group.id === targetGroupId)
  if (!sourceGroup || !targetGroup) return config

  const from = sourceGroup.items.findIndex(
    (item) => item.permissionCode === source.permissionCode
  )
  if (from < 0) return config

  let to = targetGroup.items.length
  if (targetCode) {
    const found = targetGroup.items.findIndex(
      (item) => item.permissionCode === targetCode
    )
    if (found >= 0) to = found
  }

  const [item] = sourceGroup.items.splice(from, 1)
  item.groupId = targetGroup.id
  const sameGroup = sourceGroup.id === targetGroup.id
  const insertAt = sameGroup && from < to ? to - 1 : to
  targetGroup.items.splice(
    Math.min(insertAt, targetGroup.items.length),
    0,
    item
  )
  return normalizeMenuConfig(next)
}

/** 把分组拖到目标分组的位置（同样落在目标之前）。 */
export function applyGroupDrop(
  config: MenuConfig,
  groupId: string,
  targetGroupId: string
): MenuConfig {
  const next = cloneMenuConfig(config)
  const from = next.groups.findIndex((group) => group.id === groupId)
  const to = next.groups.findIndex((group) => group.id === targetGroupId)
  if (from < 0 || to < 0 || from === to) return config
  const [group] = next.groups.splice(from, 1)
  // 同上：向下拖动时目标下标前移一位，统一插到目标之前
  next.groups.splice(from < to ? to - 1 : to, 0, group)
  return normalizeMenuConfig(next)
}
