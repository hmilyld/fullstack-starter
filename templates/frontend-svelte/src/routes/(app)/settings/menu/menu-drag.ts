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
