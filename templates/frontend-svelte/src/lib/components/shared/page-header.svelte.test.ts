import { createRawSnippet } from "svelte"
import { describe, expect, it } from "vitest"
import { page } from "vitest/browser"
import { render } from "vitest-browser-svelte"

import PageHeader from "./page-header.svelte"

describe("PageHeader", () => {
  it("renders the title as a heading with the description", async () => {
    render(PageHeader, {
      title: "用户管理",
      description: "管理团队成员及其角色权限。",
    })

    await expect
      .element(page.getByRole("heading", { name: "用户管理" }))
      .toBeInTheDocument()
    await expect
      .element(page.getByText("管理团队成员及其角色权限。"))
      .toBeInTheDocument()
  })

  it("renders the actions slot", async () => {
    render(PageHeader, {
      title: "用户管理",
      children: createRawSnippet(() => ({
        render: () => `<button type="button">新增用户</button>`,
      })),
    })

    await expect
      .element(page.getByRole("button", { name: "新增用户" }))
      .toBeInTheDocument()
  })
})
