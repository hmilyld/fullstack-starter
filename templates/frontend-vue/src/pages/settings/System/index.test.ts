import { fireEvent, render, screen } from "@testing-library/vue"
import { createPinia, setActivePinia } from "pinia"
import { createMemoryHistory, createRouter } from "vue-router"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { SystemConfig } from "@/types/system"

const config: SystemConfig = {
  siteName: "管理系统",
  siteDescription: "运营管理后台",
  keywords: "",
  maintenanceEnabled: false,
  maintenanceMessage: "",
  openRegistration: true,
  manualReview: false,
  defaultRoleId: "user",
  welcomeMessage: "",
  defaultLocale: "zh-CN",
  smtpEnabled: false,
  smtpHost: "",
  smtpPort: 465,
  smtpUsername: "",
  smtpPassword: "",
  smtpFromName: "",
  smtpFromEmail: "",
  smtpUseSsl: true,
}

vi.mock("@/api/system", () => ({
  getSystemConfig: vi.fn(async () => ({
    code: 0,
    message: "success",
    data: { ...config },
  })),
  updateSystemConfig: vi.fn(async () => ({
    code: 0,
    message: "success",
    data: { ...config },
  })),
  testEmail: vi.fn(),
}))

vi.mock("@/api/role", () => ({
  getRoles: vi.fn(async () => ({
    code: 0,
    message: "success",
    data: { list: [], total: 0, page: 1, pageSize: 100 },
  })),
}))

import System from "./index.vue"

async function renderPage() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: "/settings/system", component: { template: "<div />" } }],
  })
  await router.push("/settings/system")
  await router.isReady()

  const pinia = createPinia()
  setActivePinia(pinia)

  render(System, { global: { plugins: [pinia, router] } })
  return screen.findByLabelText("站点名称")
}

describe("System", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("loads the current configuration into the form", async () => {
    const input = await renderPage()

    expect(input).toHaveValue("管理系统")
    expect((await screen.findAllByText("已保存")).length).toBeGreaterThan(0)
  })

  it("marks the form dirty after an edit", async () => {
    const input = await renderPage()

    await fireEvent.update(input, "新站点名称")

    expect(
      (await screen.findAllByText("有未保存的修改")).length
    ).toBeGreaterThan(0)
    expect(
      screen.getByRole("button", { name: "保存基本信息" })
    ).not.toBeDisabled()
  })
})
