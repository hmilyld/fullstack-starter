import { describe, expect, it } from "vitest"

import type { MenuConfig } from "@/types/menu"

import { applyDragEnd, cloneConfig, normalize } from "./menu-drag"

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

const codes = (config: MenuConfig, groupIndex: number) =>
  config.groups[groupIndex].items.map((item) => item.permissionCode)

describe("applyDragEnd", () => {
  it("reorders items inside one group and renumbers them", () => {
    const next = applyDragEnd(
      makeConfig(),
      { type: "item", groupId: "management", permissionCode: "users" },
      { type: "item", groupId: "management", permissionCode: "roles" }
    )

    expect(codes(next, 1)).toEqual(["roles", "users"])
    expect(next.groups[1].items.map((item) => item.sortOrder)).toEqual([1, 2])
  })

  it("moves an item into another group", () => {
    const next = applyDragEnd(
      makeConfig(),
      { type: "item", groupId: "management", permissionCode: "users" },
      { type: "group-drop", groupId: "empty" }
    )

    expect(codes(next, 1)).toEqual(["roles"])
    expect(codes(next, 2)).toEqual(["users"])
    expect(next.groups[2].items[0].groupId).toBe("empty")
  })

  it("appends to the end when dropped on a group body", () => {
    const next = applyDragEnd(
      makeConfig(),
      { type: "item", groupId: "navigation", permissionCode: "dashboard" },
      { type: "group-drop", groupId: "management" }
    )

    expect(codes(next, 1)).toEqual(["users", "roles", "dashboard"])
    expect(codes(next, 0)).toEqual([])
  })

  it("moves a group and renumbers the sort order", () => {
    const next = applyDragEnd(
      makeConfig(),
      { type: "group", groupId: "navigation" },
      { type: "group", groupId: "empty" }
    )

    expect(next.groups.map((group) => group.id)).toEqual([
      "management",
      "empty",
      "navigation",
    ])
    expect(next.groups.map((group) => group.sortOrder)).toEqual([1, 2, 3])
  })

  it("returns the current config when the drop does not change anything", () => {
    const config = makeConfig()

    expect(
      applyDragEnd(
        config,
        { type: "item", groupId: "management", permissionCode: "users" },
        { type: "item", groupId: "management", permissionCode: "users" }
      )
    ).toBe(config)

    expect(
      applyDragEnd(
        config,
        { type: "group", groupId: "management" },
        { type: "group", groupId: "management" }
      )
    ).toBe(config)
  })

  it("ignores a drag of a group onto an item", () => {
    const config = makeConfig()

    expect(
      applyDragEnd(
        config,
        { type: "group", groupId: "navigation" },
        { type: "item", groupId: "management", permissionCode: "users" }
      )
    ).toBe(config)
  })
})

describe("normalize", () => {
  it("rewrites groupId and sortOrder from the current layout", () => {
    const config = makeConfig()
    config.groups[1].items[0].groupId = "stale"
    config.groups[1].items[1].sortOrder = 99

    const next = normalize(config)

    expect(next.groups[1].items.map((item) => item.groupId)).toEqual([
      "management",
      "management",
    ])
    expect(next.groups[1].items.map((item) => item.sortOrder)).toEqual([1, 2])
    expect(next.groups.map((group) => group.sortOrder)).toEqual([1, 2, 3])
  })
})

describe("cloneConfig", () => {
  it("deep-copies items and operations", () => {
    const config = makeConfig()
    config.groups[1].items[0].operations = [
      { code: "users.edit", name: "编辑" },
    ]

    const copy = cloneConfig(config)
    copy.groups[1].items[0].operations[0].name = "改名"

    expect(config.groups[1].items[0].operations[0].name).toBe("编辑")
    expect(copy.groups[1].items[0]).not.toBe(config.groups[1].items[0])
  })
})
