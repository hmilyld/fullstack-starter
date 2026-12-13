import { describe, expect, it, vi } from "vitest"
import { page } from "vitest/browser"
import { render } from "vitest-browser-svelte"

import TablePagination from "./table-pagination.svelte"

describe("TablePagination", () => {
  it("shows the totals and calls onPageChange", async () => {
    const onPageChange = vi.fn()
    render(TablePagination, {
      page: 2,
      totalPages: 5,
      total: 42,
      onPageChange,
    })

    await expect
      .element(page.getByText("共 42 条记录，第 2 / 5 页"))
      .toBeInTheDocument()

    await page.getByRole("button", { name: "上一页" }).click()
    expect(onPageChange).toHaveBeenCalledWith(1)

    await page.getByRole("button", { name: "下一页" }).click()
    expect(onPageChange).toHaveBeenCalledWith(3)

    await page.getByRole("button", { name: "5" }).click()
    expect(onPageChange).toHaveBeenCalledWith(5)
  })

  it("disables previous on the first page", async () => {
    render(TablePagination, {
      page: 1,
      totalPages: 3,
      total: 20,
      onPageChange: vi.fn(),
    })

    await expect
      .element(page.getByRole("button", { name: "上一页" }))
      .toBeDisabled()
  })

  it("disables next on the last page", async () => {
    render(TablePagination, {
      page: 3,
      totalPages: 3,
      total: 20,
      onPageChange: vi.fn(),
    })

    await expect
      .element(page.getByRole("button", { name: "下一页" }))
      .toBeDisabled()
  })

  it("reports the selected page size", async () => {
    const onPageSizeChange = vi.fn()
    render(TablePagination, {
      page: 1,
      totalPages: 3,
      total: 120,
      pageSize: 10,
      pageSizeOptions: [10, 20, 50],
      onPageChange: vi.fn(),
      onPageSizeChange,
    })

    await page.getByRole("combobox", { name: "每页显示条数" }).click()
    await page.getByRole("option", { name: "20 条" }).click()

    expect(onPageSizeChange).toHaveBeenCalledWith(20)
  })
})
