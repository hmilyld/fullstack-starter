/**
 * 从 API 契约生成生成项目 README 的接口表。
 *
 * 事实来源：
 *   - 端点集合与权限：docs/contract/api.md（test_contract.py 断言的同一份）
 *   - 中文说明与认证列：docs/zh/README.md
 *
 * 产物：src/generated/api-table.ts，被 src/emit/readme.ts 使用。
 * docs/en/README.md 只校验端点集合一致（英文说明仍需人工维护）。
 *
 * 用法：
 *   tsx scripts/sync-api-docs.ts          # 重新生成
 *   tsx scripts/sync-api-docs.ts --check  # CI：只校验
 */

import fs from 'fs-extra';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CONTRACT = path.join(REPO_ROOT, 'docs/contract/api.md');
const ZH_README = path.join(REPO_ROOT, 'docs/zh/README.md');
const EN_README = path.join(REPO_ROOT, 'docs/en/README.md');
const OUTPUT = path.join(REPO_ROOT, 'src/generated/api-table.ts');

const METHODS = new Set(['GET', 'POST', 'PUT', 'DELETE', 'PATCH']);

export type ApiEndpoint = {
  method: string;
  path: string;
  description: string;
  auth: string;
};

/** 路径参数名两栈写法不同（`{id}` / `:id` / `:jobId`），比对时统一成占位符 */
function normalizePath(value: string): string {
  return value.replace(/\{[^}]+\}/g, ':p').replace(/:[A-Za-z_][\w]*/g, ':p');
}

/** 契约表格：| 方法 | `路径` | 权限 | [说明] | */
export function parseContract(source: string): ApiEndpoint[] {
  const rows: ApiEndpoint[] = [];
  for (const line of source.split('\n')) {
    const match = /^\|\s*(GET|POST|PUT|DELETE|PATCH)\s*\|\s*`([^`]+)`\s*\|\s*([^|]*)\|/.exec(line);
    if (!match) continue;
    rows.push({ method: match[1], path: match[2], description: '', auth: match[3].trim() });
  }
  return rows;
}

/** README 表格：| 方法 | 路径 | 说明 | 认证 | */
export function parseReadme(source: string): ApiEndpoint[] {
  const rows: ApiEndpoint[] = [];
  for (const line of source.split('\n')) {
    const cells = line.split('|').map((cell) => cell.trim());
    if (cells.length < 6) continue;
    if (!METHODS.has(cells[1])) continue;
    if (!cells[2].startsWith('/api/')) continue;
    rows.push({
      method: cells[1],
      path: cells[2],
      description: cells[3],
      auth: cells[4],
    });
  }
  return rows;
}

export function buildTable(contract: ApiEndpoint[], zh: ApiEndpoint[]): ApiEndpoint[] {
  const byKey = new Map(zh.map((row) => [`${row.method} ${normalizePath(row.path)}`, row]));
  return contract.map((row) => {
    const documented = byKey.get(`${row.method} ${normalizePath(row.path)}`);
    return {
      method: row.method,
      path: documented?.path ?? row.path,
      description: documented?.description ?? '',
      auth: documented?.auth ?? row.auth,
    };
  });
}

export function renderModule(rows: ApiEndpoint[]): string {
  // 与项目 prettier 配置一致：优先单引号，字符串里只有单引号时改用双引号
  const quote = (value: string) => {
    const escaped = value.replace(/\\/g, '\\\\').replace(/\n/g, '\\n');
    const hasSingle = escaped.includes("'");
    const hasDouble = escaped.includes('"');
    if (hasSingle && !hasDouble) return `"${escaped}"`;
    return `'${escaped.replace(/'/g, "\\'")}'`;
  };

  const entries = rows
    .map(
      (row) => `  {
    method: ${quote(row.method)},
    path: ${quote(row.path)},
    description: ${quote(row.description)},
    auth: ${quote(row.auth)},
  },`
    )
    .join('\n');

  return `// 由 scripts/sync-api-docs.ts 从 docs/contract/api.md 与 docs/zh/README.md 生成，请勿手改。

export type ApiEndpoint = {
  method: string;
  path: string;
  description: string;
  auth: string;
};

export const API_ENDPOINTS: ApiEndpoint[] = [
${entries}
];
`;
}

async function main(): Promise<void> {
  const checkOnly = process.argv.includes('--check');

  const contract = parseContract(await fs.readFile(CONTRACT, 'utf8'));
  const zh = parseReadme(await fs.readFile(ZH_README, 'utf8'));
  const en = parseReadme(await fs.readFile(EN_README, 'utf8'));

  if (contract.length === 0) throw new Error('契约里没有解析到任何端点');

  const contractKeys = new Set(contract.map((row) => `${row.method} ${normalizePath(row.path)}`));
  const zhKeys = new Set(zh.map((row) => `${row.method} ${normalizePath(row.path)}`));
  const enKeys = new Set(en.map((row) => `${row.method} ${normalizePath(row.path)}`));

  const problems: string[] = [];
  for (const key of contractKeys) {
    if (!zhKeys.has(key)) problems.push(`docs/zh/README.md 缺少 ${key}`);
    if (!enKeys.has(key)) problems.push(`docs/en/README.md 缺少 ${key}`);
  }
  for (const key of zhKeys) {
    if (!contractKeys.has(key)) problems.push(`docs/zh/README.md 多出 ${key}（契约里没有）`);
  }
  for (const key of enKeys) {
    if (!contractKeys.has(key)) problems.push(`docs/en/README.md 多出 ${key}（契约里没有）`);
  }
  if (problems.length > 0) {
    for (const problem of problems) console.error(`✗ ${problem}`);
    console.error('\n先对齐 docs/contract/api.md 与两份 README 的端点集合');
    process.exit(1);
  }

  const next = renderModule(buildTable(contract, zh));
  const current = (await fs.pathExists(OUTPUT)) ? await fs.readFile(OUTPUT, 'utf8') : '';

  if (current === next) {
    console.log(`接口表已是最新（${contract.length} 个端点）`);
    return;
  }
  if (checkOnly) {
    console.error('src/generated/api-table.ts 与契约不一致，请运行 npm run sync:api-docs');
    process.exit(1);
  }

  await fs.ensureDir(path.dirname(OUTPUT));
  await fs.writeFile(OUTPUT, next, 'utf8');
  console.log(`已更新接口表（${contract.length} 个端点）`);
}

const isDirectRun =
  process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectRun) await main();
