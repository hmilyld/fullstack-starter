import type { FormEvent } from "react"
import { useTranslation } from "react-i18next"

import { FormDialog } from "@/components/shared/form-dialog"
import { IconPicker } from "@/components/shared/icon-picker"
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { useGroupLabel, useMenuLabel } from "@/hooks/use-menu-label"
import { OPERATION_PRESETS } from "@/lib/access-tree"
import type { MenuGroup, MenuItem, MenuOperation } from "@/types/menu"

export type MenuItemForm = {
  permissionCode: string
  name: string
  groupId: string
  route: string
  icon: string
  hidden: boolean
}

export type MenuOperationForm = {
  name: string
  verb: string
  code: string
  custom: boolean
}

type GroupDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  editing: boolean
  name: string
  onNameChange: (name: string) => void
  submitting: boolean
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
}

export function GroupDialog({
  open,
  onOpenChange,
  editing,
  name,
  onNameChange,
  submitting,
  onSubmit,
}: GroupDialogProps) {
  const { t } = useTranslation()

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={
        editing
          ? t("menuPage.dialogs.group.editTitle")
          : t("menuPage.dialogs.group.addTitle")
      }
      description={t("menuPage.dialogs.group.description")}
      submitting={submitting}
      onSubmit={onSubmit}
    >
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor="group-name">
            {t("menuPage.dialogs.group.name")}
          </FieldLabel>
          <Input
            name="group-name"
            autoComplete="off"
            id="group-name"
            value={name}
            onChange={(event) => onNameChange(event.target.value)}
            required
          />
        </Field>
      </FieldGroup>
    </FormDialog>
  )
}

type ItemDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  editingItem: MenuItem | null
  form: MenuItemForm
  setForm: React.Dispatch<React.SetStateAction<MenuItemForm>>
  groups: MenuGroup[]
  submitting: boolean
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
}

export function ItemDialog({
  open,
  onOpenChange,
  editingItem,
  form,
  setForm,
  groups,
  submitting,
  onSubmit,
}: ItemDialogProps) {
  const { t } = useTranslation()
  const groupLabel = useGroupLabel()
  const critical =
    editingItem?.permissionCode === "menus" ||
    editingItem?.permissionCode === "settings"

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={
        editingItem
          ? t("menuPage.dialogs.item.editTitle")
          : t("menuPage.dialogs.item.addTitle")
      }
      description={t("menuPage.dialogs.item.description")}
      submitting={submitting}
      onSubmit={onSubmit}
    >
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor="item-code">
            {t("menuPage.dialogs.item.code")}
          </FieldLabel>
          <Input
            name="item-code"
            autoComplete="off"
            spellCheck={false}
            id="item-code"
            value={form.permissionCode}
            onChange={(event) =>
              setForm((current) => ({
                ...current,
                permissionCode: event.target.value,
              }))
            }
            disabled={!!editingItem}
            required
            pattern="^[a-z0-9_.-]+$"
            title={t("menuPage.dialogs.item.codePattern")}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="item-name">
            {t("menuPage.dialogs.item.name")}
          </FieldLabel>
          <Input
            name="item-name"
            autoComplete="off"
            id="item-name"
            value={form.name}
            onChange={(event) =>
              setForm((current) => ({ ...current, name: event.target.value }))
            }
            required
          />
        </Field>
        <Field>
          <FieldLabel>{t("menuPage.dialogs.item.group")}</FieldLabel>
          <Select
            value={form.groupId}
            onValueChange={(value) =>
              setForm((current) => ({ ...current, groupId: value }))
            }
          >
            <SelectTrigger
              className="w-full"
              aria-label={t("menuPage.dialogs.item.group")}
            >
              <SelectValue
                placeholder={t("menuPage.dialogs.item.selectGroup")}
              />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                {groups.map((group) => (
                  <SelectItem key={group.id} value={group.id}>
                    {groupLabel(group)}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        </Field>
        <Field>
          <FieldLabel htmlFor="item-route">
            {t("menuPage.dialogs.item.route")}
          </FieldLabel>
          <Input
            name="item-route"
            autoComplete="off"
            spellCheck={false}
            id="item-route"
            value={form.route}
            placeholder="/settings/example"
            onChange={(event) =>
              setForm((current) => ({ ...current, route: event.target.value }))
            }
            required
          />
        </Field>
        <Field>
          <FieldLabel>{t("menuPage.dialogs.item.icon")}</FieldLabel>
          <IconPicker
            value={form.icon}
            onChange={(icon) => setForm((current) => ({ ...current, icon }))}
          />
        </Field>
        <Field orientation="horizontal">
          <div className="flex flex-1 flex-col gap-1">
            <FieldLabel htmlFor="item-visible">
              {t("menuPage.dialogs.item.visible")}
            </FieldLabel>
            <FieldDescription>
              {critical
                ? t("menuPage.dialogs.item.criticalHint")
                : t("menuPage.dialogs.item.visibleHint")}
            </FieldDescription>
          </div>
          <Switch
            id="item-visible"
            checked={!form.hidden}
            onCheckedChange={(visible) =>
              setForm((current) => ({ ...current, hidden: !visible }))
            }
          />
        </Field>
      </FieldGroup>
    </FormDialog>
  )
}

type OperationDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  editingOperation: MenuOperation | null
  menu: MenuItem | null
  form: MenuOperationForm
  setForm: React.Dispatch<React.SetStateAction<MenuOperationForm>>
  onVerbChange: (verb: string) => void
  onCustomChange: (custom: boolean) => void
  submitting: boolean
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
}

export function OperationDialog({
  open,
  onOpenChange,
  editingOperation,
  menu,
  form,
  setForm,
  onVerbChange,
  onCustomChange,
  submitting,
  onSubmit,
}: OperationDialogProps) {
  const { t } = useTranslation()
  const menuLabel = useMenuLabel()

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={
        editingOperation
          ? t("menuPage.dialogs.operation.editTitle")
          : t("menuPage.dialogs.operation.addTitle")
      }
      description={
        menu
          ? t("menuPage.dialogs.operation.description", {
              name: menuLabel(menu),
              code: menu.permissionCode,
            })
          : undefined
      }
      submitting={submitting}
      onSubmit={onSubmit}
    >
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor="operation-name">
            {t("menuPage.dialogs.operation.name")}
          </FieldLabel>
          <Input
            name="operation-name"
            autoComplete="off"
            id="operation-name"
            placeholder={t("menuPage.dialogs.operation.namePlaceholder")}
            value={form.name}
            onChange={(event) =>
              setForm((current) => ({ ...current, name: event.target.value }))
            }
            required
          />
        </Field>
        {!editingOperation && (
          <Field>
            <FieldLabel>{t("menuPage.dialogs.operation.preset")}</FieldLabel>
            <Select value={form.verb} onValueChange={onVerbChange}>
              <SelectTrigger
                className="w-full"
                aria-label={t("menuPage.dialogs.operation.preset")}
              >
                <SelectValue
                  placeholder={t(
                    "menuPage.dialogs.operation.presetPlaceholder"
                  )}
                />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  {OPERATION_PRESETS.map((preset) => (
                    <SelectItem key={preset.verb} value={preset.verb}>
                      {t(`menuPage.verbs.${preset.verb}`)}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </Field>
        )}
        <Field orientation="horizontal">
          <div className="flex flex-1 flex-col gap-1">
            <FieldLabel htmlFor="operation-custom">
              {t("menuPage.dialogs.operation.custom")}
            </FieldLabel>
            <FieldDescription>
              {t("menuPage.dialogs.operation.customHint")}
            </FieldDescription>
          </div>
          <Switch
            id="operation-custom"
            checked={form.custom}
            disabled={!!editingOperation}
            onCheckedChange={onCustomChange}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="operation-code">
            {t("menuPage.dialogs.operation.code")}
          </FieldLabel>
          <Input
            name="operation-code"
            autoComplete="off"
            spellCheck={false}
            id="operation-code"
            value={form.code}
            onChange={(event) =>
              setForm((current) => ({ ...current, code: event.target.value }))
            }
            disabled={!form.custom || !!editingOperation}
            required
            pattern="^[a-z0-9_.-]+$"
            title={t("menuPage.dialogs.operation.codePattern")}
          />
          <FieldDescription>
            {t("menuPage.dialogs.operation.codeHint")}
          </FieldDescription>
        </Field>
      </FieldGroup>
    </FormDialog>
  )
}
