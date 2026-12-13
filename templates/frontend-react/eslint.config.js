import js from "@eslint/js"
import globals from "globals"
import reactHooks from "eslint-plugin-react-hooks"
import reactRefresh from "eslint-plugin-react-refresh"
import tseslint from "typescript-eslint"
import { defineConfig, globalIgnores } from "eslint/config"

export default defineConfig([
  globalIgnores(["dist", "coverage"]),
  {
    files: ["**/*.{ts,tsx}"],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      globals: {
        ...globals.browser,
        // 构建时注入，见 vite.config.ts 的 define
        __APP_VERSION__: "readonly",
      },
    },
    rules: {
      "react-refresh/only-export-components": "off",
      // 关闭 set-state-in-effect 会放过双请求/渲染循环；开启需先重构 14 处
      // 「翻页或搜索后清空选择」的 effect，单独一轮处理，见审计 F-19。
      "react-hooks/set-state-in-effect": "off",
    },
  },
])
