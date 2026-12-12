import assert from 'node:assert/strict';
import { test } from 'node:test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'fs-extra';

import { parseJavaMessages, parsePythonMessages } from '../scripts/check-messages.js';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('parses Python messages including multi-line entries', () => {
  const messages = parsePythonMessages(`
_EN_MESSAGES: dict[str, str] = {
    "权限不足": "Permission denied.",
    "账号正在审核中，请等待管理员批准": (
        "Your account is under review."
    ),
}
`);

  assert.equal(messages.size, 2);
  assert.equal(messages.get('权限不足'), 'Permission denied.');
  assert.equal(messages.get('账号正在审核中，请等待管理员批准'), 'Your account is under review.');
});

test('parses Java messages including multi-line entries', () => {
  const messages = parseJavaMessages(`
      Map.ofEntries(
          Map.entry("权限不足", "Permission denied."),
          Map.entry(
              "账号正在审核中，请等待管理员批准",
              "Your account is under review."));
`);

  assert.equal(messages.size, 2);
  assert.equal(messages.get('权限不足'), 'Permission denied.');
});

test('both real catalogs translate every explicit call site', async () => {
  const python = parsePythonMessages(
    await fs.readFile(path.join(repoRoot, 'templates/backend-python/app/core/i18n.py'), 'utf8')
  );
  const java = parseJavaMessages(
    await fs.readFile(
      path.join(
        repoRoot,
        'templates/backend-java/src/main/java/com/hmilyld/fullstack/common/i18n/MessageCatalog.java'
      ),
      'utf8'
    )
  );

  for (const key of [
    '未登录或登录已过期',
    '权限不足',
    '请求参数校验失败',
    '服务器内部错误',
    '系统正在导入数据，请稍后重试',
    '测试邮件发送成功',
  ]) {
    assert.ok(python.has(key), `Python 目录缺少 ${key}`);
    assert.ok(java.has(key), `Java 目录缺少 ${key}`);
    assert.equal(java.get(key), python.get(key), `${key} 的英文不一致`);
  }
});
