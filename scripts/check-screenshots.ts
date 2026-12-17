/**
 * 校验 README 截图与文档站截图一致。
 *
 * 同一组图同时用于仓库 README（docs/images）与文档站（../fullstack-starter-docs/public/shots），
 * 靠人工复制容易只更新一侧。文档站是独立仓库，不存在时跳过并提示。
 *
 * 用法：tsx scripts/check-screenshots.ts
 */

import crypto from 'node:crypto';
import fs from 'fs-extra';
import path from 'path';
import { fileURLToPath } from 'url';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const README_IMAGES = path.join(REPO_ROOT, 'docs/images');
const DOCS_SHOTS = path.resolve(REPO_ROOT, '..', 'fullstack-starter-docs/public/shots');

async function hashes(dir: string): Promise<Map<string, string>> {
  const result = new Map<string, string>();
  for (const name of await fs.readdir(dir)) {
    const file = path.join(dir, name);
    const stat = await fs.stat(file);
    if (!stat.isFile()) continue;
    const digest = crypto
      .createHash('sha256')
      .update(await fs.readFile(file))
      .digest('hex');
    result.set(name, digest);
  }
  return result;
}

async function main(): Promise<void> {
  if (!(await fs.pathExists(DOCS_SHOTS))) {
    console.warn(`跳过（文档站不在同级目录）: ${DOCS_SHOTS}`);
    return;
  }

  const images = await hashes(README_IMAGES);
  const shots = await hashes(DOCS_SHOTS);
  const problems: string[] = [];

  for (const [name, digest] of images) {
    const other = shots.get(name);
    if (other === undefined) {
      problems.push(`文档站缺少 ${name}`);
    } else if (other !== digest) {
      problems.push(`${name} 两侧内容不同`);
    }
  }
  for (const name of shots.keys()) {
    if (!images.has(name)) problems.push(`docs/images 缺少 ${name}`);
  }

  if (problems.length > 0) {
    for (const problem of problems) console.error(`✗ ${problem}`);
    console.error('\n截图不一致，请重新截取并同时更新 docs/images 与文档站 public/shots');
    process.exit(1);
  }

  console.log(`✓ 截图一致（${images.size} 张）`);
}

await main();
