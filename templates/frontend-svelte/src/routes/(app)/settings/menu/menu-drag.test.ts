import { describe, expect, it } from "vitest"

import type { MenuConfig } from "#lib/types/menu.js"

import {
  applyGroupDrop,
  applyItemDrop,
  moveMenuGroup,
  moveMenuItem,
  normalizeMenuConfig,
} from "./menu-drag"

function makeConfig(): MenuConfig {
  return {
    version: 1,
    groups: [
      {
        id: "navigation",
        name: "导航",
        sortOrder: 1,
        isSystem: true,
        items: [
          {
            permissionCode: "dashboard",
            name: "仪表盘",
            groupId: "navigation",
            route: "/dashboard",
            icon: "layout-dashboard",
            sortOrder: 1,
            isSystem: true,
            hidden: false,
            operations: [],
          },
        ],
      },
      {
        id: "management",
        name: "管理",
        sortOrder: 2,
        isSystem: true,
        items: [
          {
            permissionCode: "users",
            name: "用户管理",
            groupId: "management",
            route: "/settings/user",
            icon: "users",
            sortOrder: 1,
            isSystem: true,
            hidden: false,
            operations: [],
          },
          {
            permissionCode: "roles",
            name: "角色管理",
            groupId: "management",
            route: "/settings/role",
            icon: "shield-check",
            sortOrder: 2,
            isSystem: true,
            hidden: false,
            operations: [],
          },
        ],
      },
      {
        id: "empty",
        name: "空分组",
        sortOrder: 3,
        isSystem: false,
        items: [],
      },
    ],
  }
}

describe("menu-drag", () => {
  it("moves a group and renumbers the sort order", () => {
    const next = moveMenuGroup(makeConfig(), "empty", -1)

    expect(next.groups.map((group) => group.id)).toEqual([
      "navigation",
      "empty",
      "management",
    ])
    expect(next.groups.map((group) => group.sortOrder)).toEqual([1, 2, 3])
  })

  it("keeps the order when a group cannot move further", () => {
    const next = moveMenuGroup(makeConfig(), "navigation", -1)

    expect(next.groups.map((group) => group.id)).toEqual([
      "navigation",
      "management",
      "empty",
    ])
  })

  it("moves an item within a group", () => {
    const next = moveMenuItem(makeConfig(), "management", "users", 1)

    expect(next.groups[1].items.map((item) => item.permissionCode)).toEqual([
      "roles",
      "users",
    ])
    expect(next.groups[1].items.map((item) => item.sortOrder)).toEqual([1, 2])
  })

  it("does not mutate the source config", () => {
    const config = makeConfig()
    const before = JSON.stringify(config)

    moveMenuItem(config, "management", "users", 1)

    expect(JSON.stringify(config)).toBe(before)
  })

  it("normalizes groupId and sortOrder from the current layout", () => {
    const config = makeConfig()
    config.groups[1].items[0].groupId = "stale"
    config.groups[1].items[1].sortOrder = 99

    const next = normalizeMenuConfig(config)

    expect(next.groups[1].items.map((item) => item.groupId)).toEqual([
      "management",
      "management",
    ])
    expect(next.groups[1].items.map((item) => item.sortOrder)).toEqual([1, 2])
    expect(next.groups.map((group) => group.sortOrder)).toEqual([1, 2, 3])
  })
})

describe("applyItemDrop", () => {
  function configWithItems(): MenuConfig {
    const config = makeConfig()
    config.groups[1].items.push({
      permissionCode: "audit",
      name: "审计日志",
      groupId: "management",
      route: "/settings/audit-log",
      icon: "scroll",
      sortOrder: 3,
      isSystem: true,
      hidden: false,
      operations: [],
    })
    return config
  }

  it("drops a downward item before the target", () => {
    const next = applyItemDrop(
      configWithItems(),
      { groupId: "management", permissionCode: "users" },
      "management",
      "audit"
    )

    expect(next.groups[1].items.map((item) => item.permissionCode)).toEqual([
      "roles",
      "users",
      "audit",
    ])
  })

  it("drops an upward item before the target", () => {
    const next = applyItemDrop(
      configWithItems(),
      { groupId: "management", permissionCode: "audit" },
      "management",
      "users"
    )

    expect(next.groups[1].items.map((item) => item.permissionCode)).toEqual([
      "audit",
      "users",
      "roles",
    ])
  })

  it("keeps the order when dropped onto the next item", () => {
    const config = configWithItems()
    const next = applyItemDrop(
      config,
      { groupId: "management", permissionCode: "users" },
      "management",
      "roles"
    )

    expect(next.groups[1].items.map((item) => item.permissionCode)).toEqual([
      "users",
      "roles",
      "audit",
    ])
  })

  it("appends when dropped on an empty group", () => {
    const next = applyItemDrop(
      configWithItems(),
      { groupId: "management", permissionCode: "users" },
      "empty",
      null
    )

    expect(next.groups[2].items.map((item) => item.permissionCode)).toEqual([
      "users",
    ])
    expect(next.groups[2].items[0].groupId).toBe("empty")
  })
})

describe("applyGroupDrop", () => {
  it("moves a group before the target and renumbers", () => {
    const next = applyGroupDrop(makeConfig(), "navigation", "empty")

    expect(next.groups.map((group) => group.id)).toEqual([
      "management",
      "navigation",
      "empty",
    ])
    expect(next.groups.map((group) => group.sortOrder)).toEqual([1, 2, 3])
  })

  it("returns the same config when dropped onto itself", () => {
    const config = makeConfig()

    expect(applyGroupDrop(config, "navigation", "navigation")).toBe(config)
  })
})
