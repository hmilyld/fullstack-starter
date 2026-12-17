<script lang="ts">
  import { untrack } from "svelte"

  import type { ApiResponse, PaginatedData } from "#lib/types/common.js"

  import {
    usePagedList,
    type ListParams,
  } from "../lib/hooks/use-paged-list.svelte.js"

  let {
    fetcher,
    pageSize = 8,
    page,
    onPageChange,
    initialSearch = "",
  }: {
    fetcher: (
      params: ListParams & { page: number; pageSize: number }
    ) => Promise<ApiResponse<PaginatedData<{ id: string }>>>
    pageSize?: number
    page: number
    onPageChange: (page: number) => void
    initialSearch?: string
  } = $props()

  // 只在挂载时取一次初始值，之后由本组件的按钮改变
  let search = $state(untrack(() => initialSearch))

  const list = usePagedList<{ id: string }>({
    fetcher: (options) => fetcher(options),
    params: () => ({ search }),
    pageSize: () => pageSize,
    page: () => page,
    onPageChange: (next) => onPageChange(next),
  })
</script>

<div data-testid="items">
  {#each list.items as item (item.id)}
    <span data-item>{item.id}</span>
  {/each}
</div>
<div data-testid="total">{list.total}</div>
<div data-testid="total-pages">{list.totalPages}</div>
<div data-testid="page">{list.page}</div>
<div data-testid="loading">{String(list.loading)}</div>
<div data-testid="error">{list.error ?? ""}</div>
<button type="button" onclick={() => list.refresh()}>refresh</button>
<button type="button" onclick={() => (search = "user")}>set-search</button>
