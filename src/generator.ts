import fs from 'fs-extra';
import path from 'path';
import { fileURLToPath } from 'url';

import {
  generateDockerCompose,
  generateDockerfile,
  generateDockerignore,
  generateNginxConf,
} from './emit/docker.js';
import { generateReadme } from './emit/readme.js';
import { generateBuildSh, generateDevSh } from './emit/scripts.js';
import type { BackendType, FrontendType } from './types.js';

export type { BackendType, FrontendType } from './types.js';

/** 项目名只允许小写字母、数字与连字符；CLI 与直接调用 generateProject 用同一份规则 */
export const PROJECT_NAME_PATTERN = /^[a-z0-9-]+$/;

export function isValidProjectName(name: string): boolean {
  return PROJECT_NAME_PATTERN.test(name);
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const TEMPLATES_DIR = path.join(__dirname, '..', 'templates');

export type GenerateOptions = {
  /** 生成目录，默认当前工作目录；测试用它避免改全局 cwd */
  cwd?: string;
};

export async function generateProject(
  projectName: string,
  frontend: FrontendType,
  backend: BackendType,
  options: GenerateOptions = {}
): Promise<void> {
  if (!isValidProjectName(projectName)) {
    throw new Error('项目名称只能包含小写字母、数字和连字符');
  }

  const projectPath = path.join(options.cwd ?? process.cwd(), projectName);

  if (await fs.pathExists(projectPath)) {
    throw new Error(`目录 ${projectName} 已存在`);
  }

  await fs.mkdir(projectPath, { recursive: true });

  await copyTemplate('base', projectPath);
  await copyTemplate(`frontend-${frontend}`, path.join(projectPath, 'frontend'));

  // 允许 esbuild 等依赖执行构建脚本

  await copyTemplate(`backend-${backend}`, path.join(projectPath, 'backend'));

  await Promise.all([
    generateDevSh(projectPath, frontend, backend),
    generateBuildSh(projectPath, frontend, backend),
    generateDockerfile(projectPath, frontend, backend),
    generateDockerCompose(projectPath, backend),
    generateDockerignore(projectPath),
    generateNginxConf(projectPath),
    generateReadme(projectPath, projectName, frontend, backend),
  ]);

  await initGit(projectPath);
}

async function copyTemplate(templateName: string, destination: string): Promise<void> {
  const templatePath = path.join(TEMPLATES_DIR, templateName);
  if (!(await fs.pathExists(templatePath))) {
    throw new Error(`模板 ${templateName} 不存在`);
  }
  await fs.copy(templatePath, destination, {
    // Skip local build/runtime artifacts so they never leak into generated projects.
    // `data/` holds the local SQLite database and export temp files from running the
    // template backend; copying it would ship local users and credentials.
    filter: (src) => {
      const relative = path.relative(templatePath, src);
      if (!relative) return true;
      const segments = relative.split(path.sep);
      const ignored = new Set([
        '__pycache__',
        'node_modules',
        '.git',
        'target',
        'dist',
        'dist-ssr',
        '.ruff_cache',
        '.mypy_cache',
        '.pytest_cache',
        '.venv',
        'venv',
        '.svelte-kit',
        'coverage',
        'test-results',
        'playwright-report',
        'blob-report',
      ]);
      if (segments.some((segment) => ignored.has(segment))) return false;
      if (src.endsWith('.pyc')) return false;
      // 本地 .env 可能含真实密钥，绝不能进入用户项目；.env.example 是模板，保留
      if (
        segments.some(
          (segment) =>
            segment === '.env' || (segment.startsWith('.env.') && !segment.endsWith('.example'))
        )
      ) {
        return false;
      }
      // 本地运行模板产生的构建/调试产物，绝不能进入用户项目
      if (segments.some((segment) => segment.endsWith('.egg-info'))) return false;
      // 模板根目录下的本地 SQLite 调试库（如运行后端时生成的 probe.db / app.db）
      if (segments.length === 1 && /\.(db|sqlite3)$/.test(relative)) return false;
      if (segments[0] === 'data') {
        // Keep only the placeholder so the runtime directory exists in new projects.
        return segments.length === 1 || relative === path.join('data', '.gitkeep');
      }
      return true;
    },
  });
}

async function initGit(projectPath: string): Promise<void> {
  try {
    const { execSync } = await import('child_process');
    execSync('git init', { cwd: projectPath, stdio: 'ignore' });
    execSync('git add .', { cwd: projectPath, stdio: 'ignore' });
    execSync('git commit -m "初始提交"', { cwd: projectPath, stdio: 'ignore' });
  } catch (error) {
    // Git 初始化失败不影响项目生成，但保留线索便于排查
    console.debug('git init skipped:', error instanceof Error ? error.message : error);
  }
}
