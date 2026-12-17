import { expect, test } from "@playwright/test"

import { mockApi, seedAuth } from "./mocks"

function pad(value: number) {
  return String(value).padStart(2, "0")
}

/** 用例里的日期都相对「今天」计算，避免写死某个月份后随时间失效 */
function dayKey(offsetDays = 0) {
  const date = new Date()
  date.setDate(date.getDate() + offsetDays)
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** 输入框里展示的格式：yyyy/MM/dd */
function dayText(key: string) {
  return key.split("-").join("/")
}

test("picks a date and time without the native control", async ({ page }) => {
  await mockApi(page)
  await seedAuth(page)
  await page.goto("/settings/audit-log")

  const start = page.locator("#audit-start")
  await expect(start).toHaveText("选择日期时间")
  await expect(page.locator('input[type="datetime-local"]')).toHaveCount(0)

  const today = dayKey()
  await start.click()
  // 日期格子的可访问名是本地化的完整日期，用 data-date 定位才稳定
  await page.locator(`[data-date="${today}"]`).click()

  await page.getByRole("textbox", { name: "小时" }).fill("08")
  await page.getByRole("textbox", { name: "分钟" }).fill("30")
  await page.getByRole("button", { name: "完成" }).click()

  await expect(start).toHaveText(`${dayText(today)} 08:30`)

  await page.getByRole("button", { name: "查询" }).click()
  await expect(page).toHaveURL(new RegExp(`startTime=${today}T08(:|%3A)30`))
})

test("keeps the date control the same height as the text inputs", async ({
  page,
}) => {
  await mockApi(page)
  await seedAuth(page)
  await page.goto("/settings/audit-log")
  await expect(page.locator("#audit-start")).toBeVisible()

  const heights = await page.evaluate(() =>
    ["audit-user", "audit-start", "audit-end"].map((id) => {
      const element = document.getElementById(id)
      if (!element) throw new Error(`missing #${id}`)
      return Math.round(element.getBoundingClientRect().height)
    })
  )

  expect(new Set(heights).size).toBe(1)
})

test("clears a picked value", async ({ page }) => {
  const today = dayKey()
  await mockApi(page)
  await seedAuth(page)
  await page.goto(`/settings/audit-log?startTime=${today}T08:30`)

  const start = page.locator("#audit-start")
  await expect(start).toHaveText(`${dayText(today)} 08:30`)

  await start.click()
  await expect(page.locator(`[data-date="${today}"]`)).toHaveAttribute(
    "aria-pressed",
    "true"
  )
  await page.getByRole("button", { name: "清除", exact: true }).click()
  await page.getByRole("button", { name: "完成" }).click()

  await expect(start).toHaveText("选择日期时间")
})

test("commits the time when the input is cleared and blurred", async ({
  page,
}) => {
  const today = dayKey()
  await mockApi(page)
  await seedAuth(page)
  await page.goto(`/settings/audit-log?startTime=${today}T08:30`)
  await page.locator("#audit-start").click()

  const hour = page.getByRole("textbox", { name: "小时" })
  await hour.click()
  await hour.press("Control+a")
  await hour.press("Backspace")
  await hour.press("Tab")

  await expect(hour).toHaveValue("00")
  await expect(page.locator("#audit-start")).toHaveText(
    `${dayText(today)} 00:30`
  )
})

test("moves the calendar with arrow keys", async ({ page }) => {
  const today = dayKey()
  const tomorrow = dayKey(1)

  await mockApi(page)
  await seedAuth(page)
  await page.goto("/settings/audit-log")

  await page.locator("#audit-start").click()
  await page.locator(`[data-date="${today}"]`).click()
  await page.keyboard.press("ArrowRight")
  await expect(page.locator(`[data-date="${tomorrow}"]`)).toBeFocused()

  await page.keyboard.press("Enter")
  await expect(page.locator("#audit-start")).toHaveText(
    `${dayText(tomorrow)} 00:00`
  )
})
