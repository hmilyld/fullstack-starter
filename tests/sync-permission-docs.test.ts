import assert from 'node:assert/strict';
import { test } from 'node:test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'fs-extra';

import {
  EN_NAMES,
  assertCatalogsMatch,
  parseJavaCatalog,
  parsePythonCatalog,
  renderChinese,
  renderEnglish,
  type PermissionItem,
} from '../scripts/sync-permission-docs.js';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

async function read(relativePath: string): Promise<string> {
  return fs.readFile(path.join(repoRoot, relativePath), 'utf8');
}

async function realCatalogs() {
  const python = parsePythonCatalog(
    await read('templates/backend-python/app/catalogs/permissions.py')
  );
  const java = parseJavaCatalog(
    await read(
      'templates/backend-java/src/main/java/com/hmilyld/fullstack/catalog/PermissionCatalog.java'
    )
  );
  return { python, java };
}

test('parses the real Python catalog', async () => {
  const { python } = await realCatalogs();

  assert.equal(python.menu.length, 9);
  assert.equal(python.operations.length, 23);
  assert.ok(python.menu.some((item) => item.code === 'users'));
  assert.ok(
    python.operations.some((item) => item.code === 'users.create' && item.parent === 'users')
  );
});

test('parses the real Java catalog and agrees with Python', async () => {
  const { python, java } = await realCatalogs();

  assert.doesNotThrow(() => assertCatalogsMatch(python, java));
  assert.equal(java.menu.length, 9);
  assert.equal(java.operations.length, 23);
  assert.ok(java.operations.some((item) => item.code === 'menus.reorder'));
});

test('detects a catalog that drifted between the two backends', () => {
  const base: PermissionItem = { code: 'users', name: '用户管理', type: 'menu' };
  const python = { menu: [base], operations: [] };
  const java = { menu: [base, { ...base, code: 'extra' }], operations: [] };

  assert.throws(() => assertCatalogsMatch(python, java), /extra/);
});

test('every permission code has an English name', async () => {
  const { python } = await realCatalogs();
  const missing = [...python.menu, ...python.operations]
    .filter((item) => !EN_NAMES[item.code])
    .map((item) => item.code);

  assert.deepEqual(missing, []);
});

test('parses a Python fixture with an operation parent', () => {
  const catalog = parsePythonCatalog(`
MENU_PERMISSIONS = [
    {"code": "demo", "name": "演示", "type": "menu"},
]
OPERATION_PERMISSIONS = [
    {"code": "demo.read", "name": "查看", "type": "operation", "parent": "demo"},
]
`);

  assert.deepEqual(catalog.menu, [{ code: 'demo', name: '演示', type: 'menu', parent: undefined }]);
  assert.deepEqual(catalog.operations, [
    { code: 'demo.read', name: '查看', type: 'operation', parent: 'demo' },
  ]);
});

test('parses a Java fixture and maps null to undefined', () => {
  const catalog = parseJavaCatalog(`
    List.of(
        new PermissionItem("demo", "演示", "menu", null),
        new PermissionItem("demo.read", "查看", "operation", "demo"));
  `);

  assert.deepEqual(catalog.menu, [{ code: 'demo', name: '演示', type: 'menu', parent: undefined }]);
  assert.deepEqual(catalog.operations, [
    { code: 'demo.read', name: '查看', type: 'operation', parent: 'demo' },
  ]);
});

test('renders the Chinese and English tables from the real catalog', async () => {
  const { python } = await realCatalogs();
  const total = python.menu.length + python.operations.length;

  const zh = renderChinese(python);
  assert.match(zh, new RegExp(`共 ${total} 个`));
  assert.match(zh, /\| `users\.create` \| 新增用户 \|/);
  assert.match(zh, /\| `admin` \| 全部 \d+ 个 \|/);

  const en = renderEnglish(python);
  assert.match(en, new RegExp(`There are ${total} in total`));
  assert.match(en, /\| `users\.create` \| Create user \|/);
});
