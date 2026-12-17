/**
 * 校验两栈的英文消息目录。
 *
 * 1. 每个显式本地化调用点（Python `localize_message` / Java `messageResolver.localize`）
 *    的原文必须在该栈目录里，否则英文请求会退回中文。
 * 2. 两栈都收录的原文，英文必须一致，避免同一错误在两端说不同的话。
 *
 * 用法：tsx scripts/check-messages.ts
 */

import fs from 'fs-extra';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PY_APP = path.join(REPO_ROOT, 'templates/backend-python/app');
const PY_CATALOG = path.join(PY_APP, 'core/i18n.py');
const JAVA_ROOT = path.join(REPO_ROOT, 'templates/backend-java/src/main/java');
const JAVA_CATALOG = path.join(JAVA_ROOT, 'com/hmilyld/fullstack/common/i18n/MessageCatalog.java');

function walk(dir: string, extension: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === '__pycache__') continue;
      out.push(...walk(full, extension));
    } else if (entry.name.endsWith(extension)) {
      out.push(full);
    }
  }
  return out;
}

/** Python 目录：`"原文": "English"`，跨行条目也能取到 key */
export function parsePythonMessages(source: string): Map<string, string> {
  const messages = new Map<string, string>();
  for (const match of source.matchAll(
    /^\s*"((?:[^"\\]|\\.)+)":\s*\(?\s*\n?\s*"((?:[^"\\]|\\.)+)"/gmu
  )) {
    messages.set(match[1], match[2]);
  }
  return messages;
}

/** Java 目录：`Map.entry("原文", "English")` */
export function parseJavaMessages(source: string): Map<string, string> {
  const messages = new Map<string, string>();
  for (const match of source.matchAll(
    /Map\.entry\(\s*"((?:[^"\\]|\\.)+)",\s*\n?\s*"((?:[^"\\]|\\.)+)"/g
  )) {
    messages.set(match[1], match[2]);
  }
  return messages;
}

export function parseCallSites(files: string[], pattern: RegExp): Set<string> {
  const keys = new Set<string>();
  for (const file of files) {
    const text = fs.readFileSync(file, 'utf8');
    for (const match of text.matchAll(pattern)) keys.add(match[1]);
  }
  return keys;
}

function main(): void {
  const python = parsePythonMessages(fs.readFileSync(PY_CATALOG, 'utf8'));
  const java = parseJavaMessages(fs.readFileSync(JAVA_CATALOG, 'utf8'));

  if (python.size === 0) throw new Error('Python 消息目录为空，检查解析正则');
  if (java.size === 0) throw new Error('Java 消息目录为空，检查解析正则');

  const problems: string[] = [];

  const pyCallSites = parseCallSites(walk(PY_APP, '.py'), /localize_message\(\s*"([^"]+)"/g);
  for (const key of pyCallSites) {
    if (!python.has(key)) problems.push(`Python 调用点缺少英文: ${key}`);
  }

  const javaCallSites = parseCallSites(
    walk(JAVA_ROOT, '.java'),
    /messageResolver\.localize\(\s*"([^"]+)"/g
  );
  for (const key of javaCallSites) {
    if (!java.has(key)) problems.push(`Java 调用点缺少英文: ${key}`);
  }

  for (const [key, english] of python) {
    const other = java.get(key);
    if (other !== undefined && other !== english) {
      problems.push(`英文不一致: ${key}\n    Python: ${english}\n    Java:   ${other}`);
    }
  }

  if (problems.length > 0) {
    for (const problem of problems) console.error(`✗ ${problem}`);
    console.error('\n消息目录不一致，请补齐两栈的英文文案');
    process.exit(1);
  }

  console.log(
    `✓ 消息目录一致（Python ${python.size} / Java ${java.size}；调用点 ${pyCallSites.size} + ${javaCallSites.size}）`
  );
}

const isDirectRun =
  process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectRun) main();
