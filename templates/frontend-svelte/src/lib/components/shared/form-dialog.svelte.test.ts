import { createRawSnippet } from "svelte"
import { describe, expect, it, vi } from "vitest"
import { page } from "vitest/browser"
import { render } from "vitest-browser-svelte"

import FormDialog from "./form-dialog.svelte"

const nameField = createRawSnippet(() => ({
  render: () => `<input aria-label="姓名" />`,
}))

describe("FormDialog", () => {
  it("renders the title and description", async () => {
    render(FormDialog, {
      open: true,
      title: "编辑用户",
      description: "修改用户信息。",
      onSubmit: vi.fn(),
      children: nameField,
    })

    await expect
      .element(page.getByRole("dialog", { name: "编辑用户" }))
      .toBeInTheDocument()
    await expect.element(page.getByText("修改用户信息。")).toBeInTheDocument()
  })

  it("submits the form", async () => {
    const onSubmit = vi.fn()
    render(FormDialog, {
      open: true,
      title: "新增用户",
      onSubmit,
      children: nameField,
    })

    await page.getByRole("button", { name: "保存" }).click()

    expect(onSubmit).toHaveBeenCalledTimes(1)
  })

  it("closes from the cancel button", async () => {
    render(FormDialog, {
      open: true,
      title: "新增用户",
      onSubmit: vi.fn(),
      children: nameField,
    })

    await page.getByRole("button", { name: "取消" }).click()

    await expect
      .element(page.getByRole("dialog", { name: "新增用户" }))
      .not.toBeInTheDocument()
  })
})
