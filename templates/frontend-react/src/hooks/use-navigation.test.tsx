import { act, renderHook, waitFor } from "@testing-library/react"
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

  it("discards an in-flight request that resolves after resetNavigation", async () => {
    let resolveFirst: (value: ReturnType<typeof response>) => void = () => {}
    mockedGetNavigation
      .mockImplementationOnce(
        () => new Promise((resolve) => (resolveFirst = resolve))
      )
      .mockImplementationOnce(async () => response([group("second")]))

    const first = renderHook(() => useNavigation())
    expect(mockedGetNavigation).toHaveBeenCalledTimes(1)

    act(() => resetNavigation())

    await act(async () => {
      resolveFirst(response([group("stale")]))
    })
    await waitFor(() => expect(first.result.current.loading).toBe(false))

    // 过期响应不能写回缓存，也不能交给旧实例
    expect(first.result.current.groups).toEqual([])

    const second = renderHook(() => useNavigation())
    await waitFor(() => expect(second.result.current.loading).toBe(false))

    expect(mockedGetNavigation).toHaveBeenCalledTimes(2)
    expect(second.result.current.groups).toEqual([group("second")])
  })
})
