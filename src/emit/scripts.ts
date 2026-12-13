import fs from 'fs-extra';
import path from 'path';

import type { BackendType, FrontendType } from '../types.js';

// ── 共享的 shell 前导 ─────────────────────────────────────

type PreludeOptions = {
  title: string;
  /** dev.sh 需要 WARN/ERROR 两个级别，build.sh 只需要 INFO */
  warn?: boolean;
  error?: boolean;
};

function shellPrelude({ title, warn = false, error = false }: PreludeOptions): string {
  const lines = [
    '#!/bin/bash',
    `# ${title}`,
    '',
    'set -e',
    "RED='\\033[0;31m'",
    "GREEN='\\033[0;32m'",
  ];
  if (warn) lines.push("YELLOW='\\033[1;33m'");
  lines.push("NC='\\033[0m'", '');
  lines.push('print_info()  { echo -e "${GREEN}[INFO]${NC} $1"; }');
  if (warn) lines.push('print_warn()  { echo -e "${YELLOW}[WARN]${NC} $1"; }');
  if (error) lines.push('print_error() { echo -e "${RED}[ERROR]${NC} $1"; }');
  return lines.join('\n');
}

// ── dev.sh ────────────────────────────────────────────────

export function generateDevSh(
  projectPath: string,
  frontend: FrontendType,
  backend: BackendType
): Promise<void> {
  const backendStart =
    backend === 'python'
      ? 'cd backend && uv run uvicorn app.main:app --reload --host 127.0.0.1 --port 8088'
      : 'cd backend && mvn spring-boot:run';

  const content = `${shellPrelude({ title: '开发环境启动脚本', warn: true, error: true })}

BACKEND_PID=""
FRONTEND_PID=""

cleanup() {
  print_info "正在停止服务..."
  [ -n "$BACKEND_PID" ]  && kill $BACKEND_PID 2>/dev/null || true
  [ -n "$FRONTEND_PID" ] && kill $FRONTEND_PID 2>/dev/null || true
  print_info "服务已停止"
}

trap cleanup EXIT INT TERM

start_backend() {
  print_info "启动后端服务..."
${
  backend === 'python'
    ? `  # 本地开发自动生成随机密钥，避免默认弱密钥被安全校验拒绝；若已在环境变量或 backend/.env 配置则沿用
  if [ -z "$JWT_SECRET_KEY" ] && ! grep -q "^JWT_SECRET_KEY=." backend/.env 2>/dev/null; then
    export JWT_SECRET_KEY="$(openssl rand -base64 48)"
    print_warn "未设置 JWT_SECRET_KEY，已为本地开发自动生成随机密钥（重启后登录会失效）"
  fi
`
    : ''
}  ${backendStart} &
  BACKEND_PID=$!
  print_info "后端服务已启动 (PID: $BACKEND_PID)"
}

start_frontend() {
  print_info "启动前端服务..."
  cd frontend && npm run dev &
  FRONTEND_PID=$!
  print_info "前端服务已启动 (PID: $FRONTEND_PID)"
}

install_deps() {
  print_info "安装前端依赖..."
  cd frontend && npm install && cd ..
${
  backend === 'python'
    ? `  print_info "安装后端依赖..."
  cd backend && uv sync && cd ..`
    : `  print_info "后端依赖通过 Maven 自动管理"`
}
}

main() {
  install_deps
  print_info "启动开发环境..."
  start_backend
  start_frontend
  print_info ""
  print_info "服务已全部启动"
  print_info "  后端 API:  http://localhost:8088"
  print_info "  前端页面:  http://localhost:5173"
  print_info "  API 文档:  http://localhost:8088/docs"
  print_info ""
  wait
}

case "\${1:-start}" in
  start)   main ;;
  stop)    cleanup ;;
  restart) cleanup; main ;;
  install) install_deps ;;
  *)       main ;;
esac
`;
  return fs.writeFile(path.join(projectPath, 'dev.sh'), content, { mode: 0o755 });
}

// ── build.sh ──────────────────────────────────────────────

export function generateBuildSh(
  projectPath: string,
  frontend: FrontendType,
  backend: BackendType
): Promise<void> {
  const backendCheck =
    backend === 'python'
      ? 'cd backend && uv run ruff check . && uv run pytest -q'
      : 'cd backend && mvn spotless:check && mvn test';

  const content = `${shellPrelude({ title: '构建脚本' })}

main() {
  print_info "开始构建项目..."
  print_info ""
  print_info "→ 构建前端..."
  cd frontend && npm run build
  print_info "  前端构建完成 ✓"
  print_info ""
  print_info "→ 检查后端代码..."
  ${backendCheck}
  print_info "  后端检查通过 ✓"
  print_info ""
  print_info "项目构建完成 🎉"
}

main
`;
  return fs.writeFile(path.join(projectPath, 'build.sh'), content, { mode: 0o755 });
}
