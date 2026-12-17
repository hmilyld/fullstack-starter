import assert from 'node:assert/strict';
import { test } from 'node:test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'fs-extra';

import { buildTable, parseContract, parseReadme, renderModule } from '../scripts/sync-api-docs.js';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('parses contract tables with and without a description column', () => {
  const rows = parseContract(`
| 方法 | 路径 | 权限 | 说明 |
|---|---|---|---|
| POST | \`/api/auth/login\` | 匿名 | 返回 token |

| 方法 | 路径 | 权限 |
|---|---|---|
| GET | \`/api/users/{id}\` | \`users\` |
`);

  assert.deepEqual(rows, [
    { method: 'POST', path: '/api/auth/login', description: '', auth: '匿名' },
    { method: 'GET', path: '/api/users/{id}', description: '', auth: '`users`' },
  ]);
});

test('parses README tables and ignores other rows', () => {
  const rows = parseReadme(`
| 方法 | 路径 | 说明 | 认证 |
|------|------|------|------|
| POST | /api/auth/login | 登录 | 否 |
| GET | /api/users | 用户列表 | 是(users) |
| — | /api/ignored | 不是接口行 | — |
`);

  assert.deepEqual(rows, [
    { method: 'POST', path: '/api/auth/login', description: '登录', auth: '否' },
    { method: 'GET', path: '/api/users', description: '用户列表', auth: '是(users)' },
  ]);
});

test('builds the table in contract order and matches by normalized path', () => {
  const contract = parseContract(`
| 方法 | 路径 | 权限 |
|---|---|---|
| GET | \`/api/users/{id}\` | \`users\` |
| GET | \`/api/data/import/{jobId}\` | 一次性任务令牌 |
`);
  const zh = parseReadme(`
| 方法 | 路径 | 说明 | 认证 |
|------|------|------|------|
| GET | /api/data/import/:id | 查询导入状态 | 一次性任务令牌 |
| GET | /api/users/:id | 用户详情 | 是(users) |
`);

  assert.deepEqual(buildTable(contract, zh), [
    { method: 'GET', path: '/api/users/:id', description: '用户详情', auth: '是(users)' },
    {
      method: 'GET',
      path: '/api/data/import/:id',
      description: '查询导入状态',
      auth: '一次性任务令牌',
    },
  ]);
});

test('falls back to the contract auth when the README has no row', () => {
  const contract = parseContract(`
| 方法 | 路径 | 权限 |
|---|---|---|
| GET | \`/api/extra\` | 登录 |
`);

  assert.deepEqual(buildTable(contract, []), [
    { method: 'GET', path: '/api/extra', description: '', auth: '登录' },
  ]);
});

test('renders a module that keeps the documented rows', async () => {
  const contract = parseContract(
    await fs.readFile(path.join(repoRoot, 'docs/contract/api.md'), 'utf8')
  );
  const zh = parseReadme(await fs.readFile(path.join(repoRoot, 'docs/zh/README.md'), 'utf8'));
  const rendered = renderModule(buildTable(contract, zh));

  assert.match(rendered, /export const API_ENDPOINTS: ApiEndpoint\[\] = \[/);
  assert.equal((rendered.match(/^ {4}method: /gm) ?? []).length, contract.length);
  assert.match(rendered, /path: '\/api\/auth\/login'/);
});
