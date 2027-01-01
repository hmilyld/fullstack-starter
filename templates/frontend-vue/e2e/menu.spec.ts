import { expect, test, type Page } from "@playwright/test"

import { mockApi, seedAuth } from "./mocks"

async function nextFrame(page: Page) {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => resolve())
      })
  )
}

async function dragMenuHandle(
  page: Page,
  sourceName: string,
  targetName: string
) {
  const source = page.getByRole("button", {
    name: `拖动 ${sourceName} 排序`,
    exact: true,
  })
  const target = page.getByRole("button", {
    name: `拖动 ${targetName} 排序`,
    exact: true,
  })
  await expect(source).toBeVisible()
  await expect(target).toBeVisible()
  const sourceBox = await source.boundingBox()
  const targetBox = await target.boundingBox()
  expect(sourceBox).not.toBeNull()
  expect(targetBox).not.toBeNull()
  if (!sourceBox || !targetBox) return

  await page.mouse.move(
    sourceBox.x + sourceBox.width / 2,
    sourceBox.y + sourceBox.height / 2
  )
  await page.mouse.down()
  // 鼠标按下拖拽手柄会立即激活拖拽，等一帧让拖拽态渲染完成再移动
  await nextFrame(page)
  await page.mouse.move(sourceBox.x + 10, sourceBox.y + 10, { steps: 5 })
  await page.mouse.move(
    targetBox.x + targetBox.width / 2,
    targetBox.y + targetBox.height / 2,
    { steps: 10 }
  )
  // dnd-kit 用 requestAnimationFrame 调度 pointermove 的落点计算，
  // 抬起前等两帧，确保最后一次移动已经被处理。
  await nextFrame(page)
  await nextFrame(page)
  await page.mouse.up()
}

async function expectDraggedAfter(
  page: Page,
  selector: string,
  dragged: string,
  anchor: string
) {
  await expect
    .poll(
      async () => {
        const items = await page.locator(selector).allTextContents()
        const draggedIndex = items.findIndex((text) => text.includes(dragged))
        const anchorIndex = items.findIndex((text) => text.includes(anchor))
        return draggedIndex > anchorIndex
      },
      { message: `期望「${dragged}」排在「${anchor}」之后` }
    )
    .toBe(true)
}

test("opens menu & permissions and expands operation permissions", async ({
  page,
}) => {
  await mockApi(page)
  await seedAuth(page)

  await page.goto("/settings/menu")

  await expect(page.getByRole("heading", { name: "菜单与权限" })).toBeVisible()
  await expect(page.getByText("/settings/user")).toBeVisible()

  await page
    .getByRole("button", {
      name: "展开 用户管理 的操作权限",
      exact: true,
    })
    .click()

  await expect(page.getByText("新增用户")).toBeVisible()
  await expect(page.getByText("users.create")).toBeVisible()

  await page
    .getByRole("button", { name: "菜单与权限 的操作", exact: true })
    .click()
  await page.getByRole("menuitem", { name: "隐藏菜单" }).click()
  await expect(page.getByText("确认隐藏菜单")).toBeVisible()
  await page.getByRole("button", { name: "取消" }).click()
  await expect(page.getByText("确认隐藏菜单")).not.toBeVisible()
})

test("disables structural actions while sorting is saving", async ({
  page,
}) => {
  await mockApi(page)
  await seedAuth(page)

  await page.goto("/settings/menu")
  await expect(page.getByText("/settings/user")).toBeVisible()

  await page
    .getByRole("button", { name: "用户管理 的操作", exact: true })
    .click()
  await page.getByRole("menuitem", { name: "下移" }).click()

  const addGroup = page.getByRole("button", { name: "新增分组" })
  await expect(addGroup).toBeDisabled()
  await expect(addGroup).toBeEnabled({ timeout: 5000 })
})

test("confirms hiding a critical menu from the edit form", async ({ page }) => {
  await mockApi(page)
  await seedAuth(page)

  await page.goto("/settings/menu")
  await expect(page.getByText("/settings/user")).toBeVisible()

  await page
    .getByRole("button", { name: "编辑 菜单与权限", exact: true })
    .click()
  await expect(page.getByText("编辑菜单")).toBeVisible()

  await page.locator("#item-visible").click()
  await page.getByRole("button", { name: "保存" }).click()

  const confirm = page.getByRole("alertdialog")
  await expect(confirm.getByText("确认隐藏菜单")).toBeVisible()
  await confirm.getByRole("button", { name: "取消" }).click()

  await expect(page.getByText("确认隐藏菜单")).not.toBeVisible()
  await expect(page.getByText("编辑菜单")).toBeVisible()
})

test("uses indented cards on compact viewports", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await mockApi(page)
  await seedAuth(page)

  await page.goto("/settings/menu")
  await expect(page.getByText("/settings/user")).toBeVisible()
  await expect(page.locator("table")).toHaveCount(0)
  await expect(
    page.getByRole("button", { name: "新增菜单" }).first()
  ).toBeVisible()
})

test("drags a menu row to reorder", async ({ page }) => {
  await mockApi(page)
  await seedAuth(page)

  await page.goto("/settings/menu")
  await expect(page.getByText("/settings/user")).toBeVisible()

  await dragMenuHandle(page, "用户管理", "菜单与权限")
  await expectDraggedAfter(page, "tbody tr", "用户管理", "菜单与权限")
})

test("drags a menu card on compact viewports", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await mockApi(page)
  await seedAuth(page)

  await page.goto("/settings/menu")
  await expect(page.getByText("/settings/user")).toBeVisible()

  await dragMenuHandle(page, "用户管理", "菜单与权限")
  await expectDraggedAfter(page, "[data-menu-item]", "用户管理", "菜单与权限")
})

test("collapses and expands a group", async ({ page }) => {
  await mockApi(page)
  await seedAuth(page)

  await page.goto("/settings/menu")
  await expect(page.getByText("/settings/user")).toBeVisible()

  await page
    .getByRole("button", { name: "收起 管理 分组", exact: true })
    .click()
  await expect(page.getByText("/settings/user")).not.toBeVisible()

  await page
    .getByRole("button", { name: "展开 管理 分组", exact: true })
    .click()
  await expect(page.getByText("/settings/user")).toBeVisible()
})
