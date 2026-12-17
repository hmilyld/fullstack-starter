import { describe, expect, it } from "vitest"

import i18n from "@/lib/i18n"

import en from "./en"
import zhCN from "./zh-CN"

function flatten(
  value: unknown,
  prefix = "",
  out: Record<string, string> = {}
) {
  for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
    const path = prefix ? `${prefix}.${key}` : key
    if (child && typeof child === "object") flatten(child, path, out)
    else out[path] = String(child)
  }
  return out
}

const catalogs = [
  ["zh-CN", zhCN],
  ["en", en],
] as const

describe("locale catalogs", () => {
  it.each(catalogs)(
    "resolves every %s key through i18next",
    (locale, messages) => {
      const missing = Object.keys(flatten(messages)).filter(
        (key) => !i18n.exists(key, { lng: locale })
      )

      expect(missing).toEqual([])
    }
  )

  it.each(catalogs)("keeps %s values non-empty", (_locale, messages) => {
    const empty = Object.entries(flatten(messages))
      .filter(([, value]) => value.trim() === "")
      .map(([key]) => key)

    expect(empty).toEqual([])
  })

  it.each(catalogs)(
    "has balanced interpolation braces in %s",
    (_locale, messages) => {
      const broken = Object.entries(flatten(messages))
        .filter(
          ([, value]) =>
            (value.match(/\{\{/g) ?? []).length !==
            (value.match(/\}\}/g) ?? []).length
        )
        .map(([key]) => key)

      expect(broken).toEqual([])
    }
  )
})
