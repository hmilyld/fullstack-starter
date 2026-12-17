/**
 * 校验三套前端模板的 locale 键结构完全一致。
 *
 * 三端共用同一份文案键（AGENTS.md「Keep the catalog key structure aligned」），
 * 但只有人工同步。漏加一个键时，对应模板会直接渲染原始 key，构建与测试都不报错。
 *
 * 用法：
 *   tsx scripts/check-locales.ts
 */

import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const CATALOGS = {
  'react/zh-CN': 'templates/frontend-react/src/locales/zh-CN.ts',
  'react/en': 'templates/frontend-react/src/locales/en.ts',
  'vue/zh-CN': 'templates/frontend-vue/src/locales/zh-CN.ts',
  'vue/en': 'templates/frontend-vue/src/locales/en.ts',
  'svelte/zh-CN': 'templates/frontend-svelte/src/lib/locales/zh-CN.ts',
  'svelte/en': 'templates/frontend-svelte/src/lib/locales/en.ts',
} as const;

type Catalog = Record<string, unknown>;

function flatten(value: unknown, prefix = ''): string[] {
  if (value === null || typeof value !== 'object') return [prefix];
  return Object.entries(value as Catalog).flatMap(([key, child]) =>
    flatten(child, `${prefix}${key}.`)
  );
}

async function load(relativePath: string): Promise<Set<string>> {
  const module = (await import(pathToFileURL(path.join(REPO_ROOT, relativePath)).href)) as {
    default: Catalog;
  };
  return new Set(flatten(module.default));
}

const entries = await Promise.all(
  Object.entries(CATALOGS).map(async ([name, file]) => [name, await load(file)] as const)
);

const [referenceName, reference] = entries[0];
const problems: string[] = [];

for (const [name, keys] of entries.slice(1)) {
  const missing = [...reference].filter((key) => !keys.has(key));
  const extra = [...keys].filter((key) => !reference.has(key));
  if (missing.length > 0) {
    problems.push(
      `${name} 缺少 ${missing.length} 个键（相对 ${referenceName}）: ${missing.slice(0, 5).join(', ')}`
    );
  }
  if (extra.length > 0) {
    problems.push(
      `${name} 多出 ${extra.length} 个键（相对 ${referenceName}）: ${extra.slice(0, 5).join(', ')}`
    );
  }
}

if (problems.length > 0) {
  for (const problem of problems) console.error(`✗ ${problem}`);
  console.error('\nlocale 键结构不一致，请在三套模板的 zh-CN/en 中同步补齐');
  process.exit(1);
}

console.log(`✓ locale 键一致（${reference.size} 个键 × ${entries.length} 份）`);
