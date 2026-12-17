import { describe, expect, it, vi } from "vitest"
import { page } from "vitest/browser"
import { render } from "vitest-browser-svelte"
import type { ApiResponse, PaginatedData } from "#lib/types/common.js"

import Harness from "../../test/use-paged-list.test-harness.svelte"

type Item = { id: string }
type Response = ApiResponse<PaginatedData<Item>>

function response(page: number, ids: string[], total = 25): Response {
  return {
    code: 0,
    message: "success",
    data: {
      list: ids.map((id) => ({ id })),
      total,
      page,
      pageSize: 8,
    },
  }
}

describe("usePagedList", () => {
  it("loads the first page and exposes the totals", async () => {
    const fetcher = vi.fn(async () => response(1, ["a"], 25))

    render(Harness, {
      fetcher,
      page: 1,
      onPageChange: () => {},
    })

    await expect.element(page.getByTestId("loading")).toHaveTextContent("false")
    expect(fetcher).toHaveBeenCalledWith({ search: "", page: 1, pageSize: 8 })
    await expect.element(page.getByTestId("total")).toHaveTextContent("25")
    await expect.element(page.getByTestId("total-pages")).toHaveTextContent("4")
    await expect.element(page.getByTestId("items")).toHaveTextContent("a")
  })

  it("surfaces a failed response as an error", async () => {
    const fetcher = vi.fn(async (): Promise<Response> => ({
      code: -1,
      message: "服务不可用",
      data: { list: [], total: 0, page: 1, pageSize: 8 },
    }))

    render(Harness, {
      fetcher,
      page: 1,
      onPageChange: () => {},
    })

    await expect
      .element(page.getByTestId("error"))
      .toHaveTextContent("服务不可用")
  })

  it("resets to the first page when the search changes", async () => {
    const onPageChange = vi.fn()
    const fetcher = vi.fn(async (params: { page: number }) =>
      response(params.page, ["a"])
    )

    render(Harness, {
      fetcher,
      page: 3,
      onPageChange,
    })

    await expect.element(page.getByTestId("loading")).toHaveTextContent("false")

    await page.getByRole("button", { name: "set-search" }).click()

    await vi.waitFor(() => expect(onPageChange).toHaveBeenCalledWith(1))
  })

  it("ignores a stale response that resolves after a newer one", async () => {
    let resolveFirst: (value: Response) => void = () => {}
    const fetcher = vi
      .fn()
      .mockImplementationOnce(
        () =>
          new Promise<Response>((resolve) => {
            resolveFirst = resolve
          })
      )
      .mockImplementationOnce(async () => response(1, ["new"]))

    render(Harness, {
      fetcher,
      page: 1,
      onPageChange: () => {},
    })

    await vi.waitFor(() => expect(fetcher).toHaveBeenCalledTimes(1))

    await page.getByRole("button", { name: "refresh" }).click()
    await vi.waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2))
    await expect.element(page.getByTestId("items")).toHaveTextContent("new")

    // 旧请求最后才返回，不能覆盖新结果
    resolveFirst(response(1, ["stale"]))
    await new Promise((resolve) => setTimeout(resolve, 10))

    await expect.element(page.getByTestId("items")).toHaveTextContent("new")
    await expect
      .element(page.getByTestId("items"))
      .not.toHaveTextContent("stale")
  })
})
