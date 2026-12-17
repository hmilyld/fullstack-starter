import { createRawSnippet } from "svelte"
import { describe, expect, it } from "vitest"
import { page } from "vitest/browser"
import { render } from "vitest-browser-svelte"

import RecordCard from "./record-card.svelte"

function text(value: string) {
  return createRawSnippet(() => ({ render: () => `<span>${value}</span>` }))
}

describe("RecordCard", () => {
  it("renders title, subtitle, meta, badges and actions", async () => {
    render(RecordCard, {
      title: "张三",
      subtitle: "zhangsan@example.com",
      meta: text("普通用户"),
      badges: text("预设"),
      actions: createRawSnippet(() => ({
        render: () => `<button type="button">更多</button>`,
      })),
    })

    await expect.element(page.getByText("张三")).toBeInTheDocument()
    await expect
      .element(page.getByText("zhangsan@example.com"))
      .toBeInTheDocument()
    await expect.element(page.getByText("普通用户")).toBeInTheDocument()
    await expect.element(page.getByText("预设")).toBeInTheDocument()
    await expect
      .element(page.getByRole("button", { name: "更多" }))
      .toBeInTheDocument()
  })

  it("prefers titleContent over title", async () => {
    render(RecordCard, {
      title: "ignored",
      titleContent: text("自定义标题"),
    })

    await expect.element(page.getByText("自定义标题")).toBeInTheDocument()
    await expect.element(page.getByText("ignored")).not.toBeInTheDocument()
  })
})
