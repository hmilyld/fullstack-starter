import { useDroppable } from "@dnd-kit/core"
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
import {
  ChevronDownIcon,
  ChevronRightIcon,
  ChevronUpIcon,
  EyeIcon,
  EyeOffIcon,
  GripVerticalIcon,
  KeyRoundIcon,
  PencilIcon,
  PlusIcon,
  Trash2Icon,
} from "lucide-react"
import { useTranslation } from "react-i18next"

import { MenuIcon } from "@/components/shared/icon-picker"
import { RowActions, type RowAction } from "@/components/shared/row-actions"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { useGroupLabel, useMenuLabel } from "@/hooks/use-menu-label"
import { groupSortableId, itemSortableId, type DragData } from "@/lib/menu-tree"
import { cn } from "@/lib/utils"
import type { MenuGroup, MenuItem, MenuOperation } from "@/types/menu"

export function SortableMenuItem({
  item,
  groupId,
  canReorder,
  canEdit,
  canDelete,
  canMoveUp,
  canMoveDown,
  canCreateOperation,
  canEditOperation,
  canDeleteOperation,
  mutationsDisabled,
  expanded,
  onToggleExpanded,
  onEdit,
  onDelete,
  onMoveUp,
  onMoveDown,
  onToggleHidden,
  onAddOperation,
  onEditOperation,
  onDeleteOperation,
}: {
  item: MenuItem
  groupId: string
  canReorder: boolean
  canEdit: boolean
  canDelete: boolean
  canMoveUp: boolean
  canMoveDown: boolean
  canCreateOperation: boolean
  canEditOperation: boolean
  canDeleteOperation: boolean
  mutationsDisabled: boolean
  expanded: boolean
  onToggleExpanded: (permissionCode: string) => void
  onEdit: (item: MenuItem) => void
  onDelete: (item: MenuItem) => void
  onMoveUp: () => void
  onMoveDown: () => void
  onToggleHidden: (item: MenuItem) => void
  onAddOperation: (item: MenuItem) => void
  onEditOperation: (item: MenuItem, operation: MenuOperation) => void
  onDeleteOperation: (item: MenuItem, operation: MenuOperation) => void
}) {
  const { t } = useTranslation()
  const menuLabel = useMenuLabel()
  const name = menuLabel(item)
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: itemSortableId(groupId, item.permissionCode),
    data: {
      type: "item",
      groupId,
      permissionCode: item.permissionCode,
    } satisfies DragData,
    disabled: !canReorder,
  })

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  }

  const actions: RowAction[] = []
  if (canEdit) {
    actions.push({
      label: item.hidden
        ? t("menuPage.actions.showInSidebar")
        : t("menuPage.actions.hideMenu"),
      icon: item.hidden ? EyeIcon : EyeOffIcon,
      disabled: mutationsDisabled,
      onSelect: () => onToggleHidden(item),
    })
    actions.push({
      label: t("menuPage.actions.edit"),
      icon: PencilIcon,
      disabled: mutationsDisabled,
      onSelect: () => onEdit(item),
    })
  }
  if (canReorder) {
    actions.push(
      {
        label: t("menuPage.actions.up"),
        icon: ChevronUpIcon,
        disabled: !canMoveUp || mutationsDisabled,
        onSelect: onMoveUp,
      },
      {
        label: t("menuPage.actions.down"),
        icon: ChevronDownIcon,
        disabled: !canMoveDown || mutationsDisabled,
        onSelect: onMoveDown,
      }
    )
  }
  if (canDelete && !item.isSystem) {
    actions.push({
      label: t("menuPage.actions.delete"),
      icon: Trash2Icon,
      destructive: true,
      separatorBefore: true,
      disabled: mutationsDisabled,
      onSelect: () => onDelete(item),
    })
  }

  function buildOperationActions(operation: MenuOperation): RowAction[] {
    const result: RowAction[] = []
    if (canEditOperation) {
      result.push({
        label: t("menuPage.actions.edit"),
        icon: PencilIcon,
        disabled: mutationsDisabled,
        onSelect: () => onEditOperation(item, operation),
      })
    }
    if (canDeleteOperation) {
      result.push({
        label: t("menuPage.actions.delete"),
        icon: Trash2Icon,
        destructive: true,
        separatorBefore: true,
        disabled: mutationsDisabled,
        onSelect: () => onDeleteOperation(item, operation),
      })
    }
    return result
  }

  const panelId = `operation-panel-${item.permissionCode}`

  return (
    <div
      ref={setNodeRef}
      style={style}
      data-menu-item={item.permissionCode}
      className={cn(
        "rounded-xl border bg-background",
        isDragging && "relative z-10 opacity-70"
      )}
    >
      <div className="flex items-center justify-between gap-3 px-3 py-2">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          {canReorder && (
            <Button
              variant="ghost"
              size="icon-xs"
              className="cursor-grab touch-none"
              aria-label={t("menuPage.aria.dragItem", { name })}
              {...attributes}
              {...listeners}
            >
              <GripVerticalIcon />
            </Button>
          )}
          <MenuIcon name={item.icon} className="size-4 shrink-0" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
              <p className="truncate text-sm font-medium">{name}</p>
              {item.isSystem && (
                <Badge variant="outline">{t("menuPage.builtIn")}</Badge>
              )}
              {item.hidden && (
                <Badge variant="secondary">{t("menuPage.hidden")}</Badge>
              )}
            </div>
            <p className="truncate text-xs text-muted-foreground">
              {item.route}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="sm"
            className="max-md:h-11 max-md:w-11 max-md:px-0"
            aria-expanded={expanded}
            aria-controls={panelId}
            aria-label={t("menuPage.aria.toggleOperations", {
              action: expanded
                ? t("menuPage.actions.collapse")
                : t("menuPage.actions.expand"),
              name,
            })}
            onClick={() => onToggleExpanded(item.permissionCode)}
          >
            <ChevronRightIcon
              className={cn("transition-transform", expanded && "rotate-90")}
            />
            <span className="hidden md:inline">
              {t("menuPage.operationCount", {
                count: item.operations.length,
              })}
            </span>
          </Button>
          <RowActions
            actions={actions}
            label={t("menuPage.itemActions", { name })}
          />
        </div>
      </div>

      {expanded && (
        <div id={panelId} className="border-t bg-muted/20 px-3 py-2">
          <div className="flex items-center justify-between gap-2 pb-1">
            <p className="text-xs font-medium text-muted-foreground">
              {t("menuPage.operationPermissions")}
            </p>
            {canCreateOperation && (
              <Button
                type="button"
                variant="ghost"
                size="xs"
                disabled={mutationsDisabled}
                onClick={() => onAddOperation(item)}
              >
                <PlusIcon data-icon="inline-start" />
                {t("menuPage.addOperation")}
              </Button>
            )}
          </div>
          {item.operations.length === 0 ? (
            <p className="px-1 py-2 text-xs text-muted-foreground">
              {t("menuPage.noOperations")}
            </p>
          ) : (
            <div className="flex flex-col gap-1">
              {item.operations.map((operation) => (
                <div
                  key={operation.code}
                  className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 hover:bg-muted/60"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <KeyRoundIcon className="size-3.5 shrink-0 text-muted-foreground" />
                    <span className="truncate text-sm">{operation.name}</span>
                    <Badge
                      variant="secondary"
                      className="font-mono text-[10px] max-md:hidden"
                    >
                      {operation.code}
                    </Badge>
                  </div>
                  <RowActions
                    actions={buildOperationActions(operation)}
                    label={t("menuPage.itemActions", {
                      name: operation.name,
                    })}
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

export function SortableGroup({
  group,
  canReorder,
  canCreate,
  canEdit,
  canDelete,
  canCreateOperation,
  canEditOperation,
  canDeleteOperation,
  mutationsDisabled,
  canMoveUp,
  canMoveDown,
  expanded,
  onToggleExpanded,
  onCreateItem,
  onEditGroup,
  onDeleteGroup,
  onEditItem,
  onDeleteItem,
  onMoveUp,
  onMoveDown,
  onMoveItem,
  onToggleHidden,
  onAddOperation,
  onEditOperation,
  onDeleteOperation,
}: {
  group: MenuGroup
  canReorder: boolean
  canCreate: boolean
  canEdit: boolean
  canDelete: boolean
  canCreateOperation: boolean
  canEditOperation: boolean
  canDeleteOperation: boolean
  mutationsDisabled: boolean
  canMoveUp: boolean
  canMoveDown: boolean
  expanded: Set<string>
  onToggleExpanded: (permissionCode: string) => void
  onCreateItem: (groupId: string) => void
  onEditGroup: (group: MenuGroup) => void
  onDeleteGroup: (group: MenuGroup) => void
  onEditItem: (item: MenuItem) => void
  onDeleteItem: (item: MenuItem) => void
  onMoveUp: () => void
  onMoveDown: () => void
  onMoveItem: (
    groupId: string,
    permissionCode: string,
    direction: -1 | 1
  ) => void
  onToggleHidden: (item: MenuItem) => void
  onAddOperation: (item: MenuItem) => void
  onEditOperation: (item: MenuItem, operation: MenuOperation) => void
  onDeleteOperation: (item: MenuItem, operation: MenuOperation) => void
}) {
  const { t } = useTranslation()
  const groupLabel = useGroupLabel()
  const name = groupLabel(group)
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: groupSortableId(group.id),
    data: { type: "group", groupId: group.id } satisfies DragData,
    disabled: !canReorder,
  })
  const { setNodeRef: setDropRef, isOver } = useDroppable({
    id: `group-drop:${group.id}`,
    data: { type: "group-drop", groupId: group.id } satisfies DragData,
  })

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  }

  const actions: RowAction[] = []
  if (canEdit) {
    actions.push({
      label: t("menuPage.actions.editGroup"),
      icon: PencilIcon,
      disabled: mutationsDisabled,
      onSelect: () => onEditGroup(group),
    })
  }
  if (canReorder) {
    actions.push(
      {
        label: t("menuPage.actions.moveUpGroup"),
        icon: ChevronUpIcon,
        disabled: !canMoveUp || mutationsDisabled,
        onSelect: onMoveUp,
      },
      {
        label: t("menuPage.actions.moveDownGroup"),
        icon: ChevronDownIcon,
        disabled: !canMoveDown || mutationsDisabled,
        onSelect: onMoveDown,
      }
    )
  }
  if (canDelete && !group.isSystem) {
    actions.push({
      label: t("menuPage.actions.deleteGroup"),
      icon: Trash2Icon,
      destructive: true,
      separatorBefore: true,
      disabled: mutationsDisabled,
      onSelect: () => onDeleteGroup(group),
    })
  }

  return (
    <Card
      ref={setNodeRef}
      style={style}
      className={cn(isDragging && "relative z-10 opacity-70")}
    >
      <CardHeader className="border-b">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2">
            {canReorder && (
              <Button
                variant="ghost"
                size="icon-xs"
                className="cursor-grab touch-none"
                aria-label={t("menuPage.aria.dragGroup", { name })}
                {...attributes}
                {...listeners}
              >
                <GripVerticalIcon />
              </Button>
            )}
            <CardTitle className="truncate">{name}</CardTitle>
            {group.isSystem && (
              <Badge variant="outline">{t("menuPage.builtIn")}</Badge>
            )}
          </div>
          <div className="flex items-center gap-1">
            {canCreate && (
              <Button
                variant="ghost"
                size="sm"
                className="max-md:w-8 max-md:px-0"
                aria-label={t("menuPage.actions.addMenu")}
                disabled={mutationsDisabled}
                onClick={() => onCreateItem(group.id)}
              >
                <PlusIcon data-icon="inline-start" />
                <span className="hidden md:inline">
                  {t("menuPage.actions.addMenu")}
                </span>
              </Button>
            )}
            <RowActions
              actions={actions}
              label={t("menuPage.groupActions", { name })}
            />
          </div>
        </div>
      </CardHeader>
      <CardContent
        ref={setDropRef}
        className={cn(
          "flex flex-col gap-1 p-2 transition-colors",
          isOver && "bg-muted/40"
        )}
      >
        <SortableContext
          items={group.items.map((item) =>
            itemSortableId(group.id, item.permissionCode)
          )}
          strategy={verticalListSortingStrategy}
        >
          {group.items.map((item, itemIndex) => (
            <SortableMenuItem
              key={item.permissionCode}
              item={item}
              groupId={group.id}
              canReorder={canReorder}
              canEdit={canEdit}
              canDelete={canDelete}
              canMoveUp={itemIndex > 0}
              canMoveDown={itemIndex < group.items.length - 1}
              canCreateOperation={canCreateOperation}
              canEditOperation={canEditOperation}
              canDeleteOperation={canDeleteOperation}
              mutationsDisabled={mutationsDisabled}
              expanded={expanded.has(item.permissionCode)}
              onToggleExpanded={onToggleExpanded}
              onEdit={onEditItem}
              onDelete={onDeleteItem}
              onMoveUp={() => onMoveItem(group.id, item.permissionCode, -1)}
              onMoveDown={() => onMoveItem(group.id, item.permissionCode, 1)}
              onToggleHidden={onToggleHidden}
              onAddOperation={onAddOperation}
              onEditOperation={onEditOperation}
              onDeleteOperation={onDeleteOperation}
            />
          ))}
        </SortableContext>
        {group.items.length === 0 && (
          <div className="rounded-xl border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
            {t("menuPage.emptyMenu")}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
