import * as React from "react"
import { useTranslation } from "react-i18next"

/** 内置菜单/分组使用导航目录中的翻译，自定义名称保持后端数据 */
export function useMenuLabel() {
  const { t } = useTranslation()
  return React.useCallback(
    (item: { isSystem?: boolean; permissionCode?: string; name: string }) =>
      item.isSystem && item.permissionCode
        ? t(`nav.items.${item.permissionCode}`, { defaultValue: item.name })
        : item.name,
    [t]
  )
}

export function useGroupLabel() {
  const { t } = useTranslation()
  return React.useCallback(
    (group: { isSystem?: boolean; id: string; name: string }) =>
      group.isSystem
        ? t(`nav.groups.${group.id}`, { defaultValue: group.name })
        : group.name,
    [t]
  )
}
