/** 列表页分页档位：用户/角色用紧凑档，审计日志/AI 模型用宽松档。 */
export const COMPACT_PAGINATION: { pageSize: number; options: number[] } = {
  pageSize: 8,
  options: [8, 16, 32],
}

export const WIDE_PAGINATION: { pageSize: number; options: number[] } = {
  pageSize: 10,
  options: [10, 20, 50],
}
