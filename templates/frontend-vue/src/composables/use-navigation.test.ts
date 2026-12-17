import { beforeEach, describe, expect, it, vi } from "vitest"

import type { NavigationGroup } from "@/types/menu"

vi.mock("@/api/menu", () => ({ getNavigation: vi.fn() }))

import { getNavigation } from "@/api/menu"

import { resetNavigation, useNavigation } from "./use-navigation"

const mockedGetNavigation = vi.mocked(getNavigation)

function group(id: string): NavigationGroup {
  return { id, name: id, sortOrder: 1, items: [] }
}

function response(data: NavigationGroup[]) {
  return { code: 0, message: "success", data }
}

describe("useNavigation", () => {
  beforeEach(() => {
    resetNavigation()
    mockedGetNavigation.mockReset()
  })

  it("ignores a request that resolves after resetNavigation", async () => {
    let resolveFirst: (value: ReturnType<typeof response>) => void = () => {}
    mockedGetNavigation
      .mockImplementationOnce(
        () => new Promise((resolve) => (resolveFirst = resolve))
      )
      .mockImplementationOnce(async () => response([group("second")]))

    const nav = useNavigation()
    const pending = nav.load()
    expect(mockedGetNavigation).toHaveBeenCalledTimes(1)

    resetNavigation()
    resolveFirst(response([group("stale")]))
    await pending

    expect(nav.groups.value).toEqual([])
    expect(nav.loaded.value).toBe(false)

    await nav.load()
    expect(mockedGetNavigation).toHaveBeenCalledTimes(2)
    expect(nav.groups.value).toEqual([group("second")])
    expect(nav.loaded.value).toBe(true)
  })
})
