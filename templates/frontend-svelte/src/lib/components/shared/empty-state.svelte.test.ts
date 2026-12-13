import { createRawSnippet } from "svelte"
import { describe, expect, it } from "vitest"
import { page } from "vitest/browser"
import { render } from "vitest-browser-svelte"

import EmptyState from "./empty-state.svelte"

describe("EmptyState", () => {
  it("renders the title and description", async () => {
    render(EmptyState, {
      title: "暂无数据",
      description: "创建第一条记录",
    })

    await expect.element(page.getByText("暂无数据")).toBeInTheDocument()
    await expect.element(page.getByText("创建第一条记录")).toBeInTheDocument()
  })

  it("renders the action slot when provided", async () => {
    render(EmptyState, {
      title: "暂无数据",
      children: createRawSnippet(() => ({
        render: () => `<button type="button">新建</button>`,
      })),
    })

    await expect
      .element(page.getByRole("button", { name: "新建" }))
      .toBeInTheDocument()
  })
})
