import fs from 'fs-extra';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const TEMPLATES_DIR = path.join(__dirname, '..', 'templates');

export type FrontendType = 'react' | 'vue' | 'svelte';
export type BackendType = 'python' | 'java';

export async function generateProject(
  projectName: string,
  frontend: FrontendType,
  backend: BackendType
): Promise<void> {
  const projectPath = path.join(process.cwd(), projectName);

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

// ── dev.sh ────────────────────────────────────────────────

function generateDevSh(
  projectPath: string,
  frontend: FrontendType,
  backend: BackendType
): Promise<void> {
  const backendStart =
    backend === 'python'
      ? 'cd backend && uv run uvicorn app.main:app --reload --host 127.0.0.1 --port 8088'
      : 'cd backend && mvn spring-boot:run';

  const content = `#!/bin/bash
# 开发环境启动脚本

set -e
RED='\\033[0;31m'
GREEN='\\033[0;32m'
YELLOW='\\033[1;33m'
NC='\\033[0m'

print_info()  { echo -e "\${GREEN}[INFO]\${NC} $1"; }
print_warn()  { echo -e "\${YELLOW}[WARN]\${NC} $1"; }
print_error() { echo -e "\${RED}[ERROR]\${NC} $1"; }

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

function generateBuildSh(
  projectPath: string,
  frontend: FrontendType,
  backend: BackendType
): Promise<void> {
  const backendCheck =
    backend === 'python'
      ? 'cd backend && uv run ruff check . && uv run pytest -q'
      : 'cd backend && mvn spotless:check && mvn test';

  const content = `#!/bin/bash
# 构建脚本

set -e
RED='\\033[0;31m'
GREEN='\\033[0;32m'
NC='\\033[0m'

print_info()  { echo -e "\${GREEN}[INFO]\${NC} $1"; }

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

// ── Dockerfile（单镜像：Nginx + 后端）────────────────────

function generateDockerfile(
  projectPath: string,
  frontend: FrontendType,
  backend: BackendType
): Promise<void> {
  let dockerfile: string;

  if (backend === 'python') {
    dockerfile = `# ============================================
# 单镜像构建：前端 + 后端 + Nginx
# ============================================

# ── 阶段 1: 构建前端 ──
FROM node:22-alpine AS frontend-builder
WORKDIR /app
COPY frontend/package.json frontend/package-lock.json* ./
RUN npm install
COPY frontend/ .
RUN npm run build

# ── 阶段 2: 运行环境 ──
FROM python:3.12-slim

# 安装 Nginx
RUN apt-get update && \\
    apt-get install -y --no-install-recommends nginx tzdata && \\
    rm -rf /var/lib/apt/lists/*

# 复制前端构建产物到 Nginx
COPY --from=frontend-builder /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf

# 安装后端依赖：以 uv.lock 为唯一来源，锁定版本，不做重新解析
WORKDIR /app
COPY backend/pyproject.toml backend/uv.lock ./
RUN pip install --no-cache-dir --upgrade pip && \\
    pip install --no-cache-dir uv
COPY backend/ .
RUN cd /app && uv export --frozen --no-dev --no-emit-project \\
      --format requirements-txt -o /tmp/requirements.lock && \\
    uv pip install --system -r /tmp/requirements.lock && \\
    uv pip install --system --no-deps -e . && \\
    rm -f /tmp/requirements.lock

# 环境变量
ENV DATABASE_URL=sqlite+aiosqlite:////app/data/app.db
ENV PYTHONUNBUFFERED=1
ENV TZ=Asia/Shanghai

VOLUME ["/app/data"]

EXPOSE 5173

# 启动脚本：同时运行 Nginx 和后端
COPY --chmod=755 <<'STARTUP' /app/startup.sh
#!/bin/bash
set -e

# 确保数据目录存在
mkdir -p /app/data

# 启动后端
cd /app
python -m uvicorn app.main:app --host 127.0.0.1 --port 8088 &
BACKEND_PID=$!

# 启动 Nginx
nginx -g "daemon off;" &
NGINX_PID=$!

stop_all() {
  kill "$BACKEND_PID" "$NGINX_PID" 2>/dev/null || true
  wait 2>/dev/null || true
}
# bash 是容器里的 1 号进程，需要把停止信号转发给两个子进程
trap 'stop_all; exit 0' TERM INT

# 任一进程退出就停掉另一个并整体退出：
# 否则后端启动失败时 Nginx 仍在对外提供页面，接口全部 502，容器状态却一直是 Up，
# 从外部看就像"卡住不动"。
STATUS=0
wait -n "$BACKEND_PID" "$NGINX_PID" || STATUS=$?
trap - TERM INT
stop_all
exit "$STATUS"
STARTUP

CMD ["/app/startup.sh"]

# 健康检查（python:3.12-slim 无 wget，使用 urllib）
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \\
  CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:5173/api/public/config', timeout=5)" || exit 1
`;
  } else {
    dockerfile = `# ============================================
# 单镜像构建：前端 + 后端 + Nginx
# ============================================

# ── 阶段 1: 构建前端 ──
FROM node:22-alpine AS frontend-builder
WORKDIR /app
COPY frontend/package.json frontend/package-lock.json* ./
RUN npm install
COPY frontend/ .
RUN npm run build

# ── 阶段 2: 构建后端 ──
FROM maven:3.9-eclipse-temurin-21 AS backend-builder
WORKDIR /app
COPY backend/pom.xml ./
RUN mvn dependency:go-offline -B
COPY backend/src ./src
RUN mvn package -DskipTests -B

# ── 阶段 3: 运行环境 ──
FROM eclipse-temurin:21-jre-alpine

WORKDIR /app

# 安装 Nginx 与时区数据（设置东八区北京时间）
RUN apk add --no-cache nginx tzdata
ENV TZ=Asia/Shanghai

# 复制前端构建产物到 Nginx
COPY --from=frontend-builder /app/dist /usr/share/nginx/html
# Alpine 的 apk nginx 从 http.d 读取站点配置，conf.d 只在根上下文加载片段
COPY nginx.conf /etc/nginx/http.d/default.conf

# 复制后端 JAR
COPY --from=backend-builder /app/target/*.jar /app/app.jar

VOLUME ["/app/data"]

EXPOSE 5173

# 启动脚本：同时运行 Nginx 和后端
COPY --chmod=755 <<'STARTUP' /app/startup.sh
#!/bin/sh
set -e

# 确保数据目录存在
mkdir -p /app/data

# 启动后端（后台）
java -jar /app/app.jar &
# 启动 Nginx（前台）
nginx -g "daemon off;"
STARTUP

CMD ["/app/startup.sh"]

# 健康检查
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \\
  CMD wget -qO- http://127.0.0.1:5173/api/public/config || exit 1
`;
  }

  return fs.writeFile(path.join(projectPath, 'Dockerfile'), dockerfile);
}

// ── docker-compose.yml ────────────────────────────────────

function generateDockerCompose(projectPath: string, backend: BackendType): Promise<void> {
  const secret =
    backend === 'python'
      ? `      - JWT_SECRET_KEY=\${JWT_SECRET_KEY:?请通过环境变量 JWT_SECRET_KEY 设置一个强随机密钥}
`
      : '';
  // 域名 / HTTPS 反代部署时，浏览器发送的 Origin 是公网地址，必须显式放行。
  // 否则 Java 栈的登录 POST 会被 Spring 的 CORS 过滤器直接拒绝为 403。
  const corsHint =
    backend === 'python'
      ? `      # 部署到域名 / HTTPS 反向代理后，把公网来源加入 CORS 白名单（JSON 数组）：
      # - CORS_ORIGINS=["https://your-domain.example"]
`
      : `      # 部署到域名 / HTTPS 反向代理后，把公网来源加入 CORS 白名单（逗号分隔）：
      # - APP_CORS_ORIGINS=https://your-domain.example
`;
  const content = `services:
  app:
    build: .
    ports:
      - "5173:5173"
    environment:
      - TZ=Asia/Shanghai
${secret}${corsHint}    volumes:
      - app-data:/app/data
    restart: unless-stopped

volumes:
  app-data:
`;
  return fs.writeFile(path.join(projectPath, 'docker-compose.yml'), content);
}

// ── .dockerignore ─────────────────────────────────────────

function generateDockerignore(projectPath: string): Promise<void> {
  const content = `node_modules
.venv
venv
dist
target
.git
.gitignore
*.db
*.db-journal
.env
.env.*
data
__pycache__
*.pyc
`;
  return fs.writeFile(path.join(projectPath, '.dockerignore'), content);
}

// ── nginx.conf ────────────────────────────────────────────

function generateNginxConf(projectPath: string): Promise<void> {
  const content = `server {
    listen 5173;
    server_name localhost;
    client_max_body_size 1g;

    # 压缩前端资源与接口响应（两个后端都没有启用压缩，JSON 由 Nginx 处理）
    gzip on;
    gzip_vary on;
    gzip_proxied any;
    gzip_min_length 1024;
    gzip_types text/plain text/css text/javascript application/javascript application/json image/svg+xml;

    # 安全响应头。注意：子 location 里一旦出现 add_header 就会覆盖这些 server 级配置，
    # 因此 /assets/ 与 /_app/immutable/ 中重复声明；需要 CSP 时在这里追加即可。
    add_header X-Content-Type-Options "nosniff" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;
    add_header Permissions-Policy "camera=(), microphone=(), geolocation=()" always;
    # 入口 HTML 里有一段首帧主题脚本，启用 CSP 时 script-src 需要 'unsafe-inline' 或该脚本的 hash：
    # add_header Content-Security-Policy "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; font-src 'self'; script-src 'self' 'unsafe-inline'" always;

    # 带 hash 的构建产物可长期缓存；重复安全头，避免被本 location 覆盖
    location /assets/ {
        root /usr/share/nginx/html;
        add_header Cache-Control "public, max-age=31536000, immutable" always;
        add_header X-Content-Type-Options "nosniff" always;
        add_header Referrer-Policy "strict-origin-when-cross-origin" always;
        add_header Permissions-Policy "camera=(), microphone=(), geolocation=()" always;
    }

    # SvelteKit 的哈希产物（React / Vue 不会命中，保留不会影响它们）
    location /_app/immutable/ {
        root /usr/share/nginx/html;
        add_header Cache-Control "public, max-age=31536000, immutable" always;
        add_header X-Content-Type-Options "nosniff" always;
        add_header Referrer-Policy "strict-origin-when-cross-origin" always;
        add_header Permissions-Policy "camera=(), microphone=(), geolocation=()" always;
    }

    # 入口 HTML 不缓存，发布后立即生效
    location = /index.html {
        root /usr/share/nginx/html;
        expires -1;
    }

    # 前端静态文件
    location / {
        root /usr/share/nginx/html;
        index index.html index.htm;
        try_files $uri $uri/ /index.html;
        expires 1h;
    }

    # 后端 API 代理（同一容器内）
    location /api/ {
        proxy_pass http://127.0.0.1:8088;
        proxy_request_buffering off;
        proxy_buffering off;
        proxy_connect_timeout 30s;
        proxy_read_timeout 3600s;
        proxy_send_timeout 3600s;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    # 接口文档（两栈路径一致）
    # Python: /docs、/openapi.json、/redoc
    # Java:   /docs 重定向到 /swagger-ui/index.html，静态资源在 /swagger-ui/
    location /docs {
        proxy_pass http://127.0.0.1:8088;
    }
    location /openapi.json {
        proxy_pass http://127.0.0.1:8088;
    }
    location /swagger-ui/ {
        proxy_pass http://127.0.0.1:8088;
    }
    location /redoc {
        proxy_pass http://127.0.0.1:8088;
    }
}
`;
  return fs.writeFile(path.join(projectPath, 'nginx.conf'), content);
}

// ── README.md ─────────────────────────────────────────────

function generateReadme(
  projectPath: string,
  projectName: string,
  frontend: FrontendType,
  backend: BackendType
): Promise<void> {
  const frontendMeta = {
    react: {
      name: 'React',
      stack: 'React + Vite + TypeScript + Tailwind CSS + shadcn/ui (Radix UI) + PWA',
    },
    vue: {
      name: 'Vue',
      stack: 'Vue 3 + Vite + TypeScript + Tailwind CSS + shadcn-vue (Reka UI) + Pinia + PWA',
    },
    svelte: {
      name: 'Svelte',
      stack:
        'Svelte 5 + SvelteKit 3 + Vite + TypeScript + Tailwind CSS + shadcn-svelte (Bits UI) + PWA',
    },
  } as const;
  const frontendName = frontendMeta[frontend].name;
  const backendName = backend === 'python' ? 'Python (FastAPI)' : 'Java (Spring Boot)';
  const secretNote =
    backend === 'python'
      ? `> 本地开发无需手动配置密钥：\`dev.sh\` 会在未设置 \`JWT_SECRET_KEY\`（环境变量或 \`backend/.env\`）时自动生成随机密钥。
> 若通过其它方式启动后端，请先设置强随机 \`JWT_SECRET_KEY\`（例如 \`openssl rand -base64 48\`），否则后端会因安全校验拒绝启动。
`
      : `> 本地开发无需额外密钥：Java 后端使用 Sa-Token 服务端会话令牌。
`;
  const migrationNote =
    backend === 'python'
      ? `> 数据库结构由 Alembic 迁移管理，后端启动时自动升级到最新版本。新增表或字段请使用
> \`cd backend && uv run alembic revision --autogenerate -m "说明"\` 生成迁移，不要手工改库。
`
      : `> 数据库结构由 Flyway 迁移管理，后端启动时自动升级到最新版本。新增迁移请放在
> \`backend/src/main/resources/db/migration/\`，不要手工改库。
`;
  const dockerRun =
    backend === 'python'
      ? `# 运行（必须设置强随机 JWT_SECRET_KEY，例如: openssl rand -base64 48）
docker run -d -p 5173:5173 -e JWT_SECRET_KEY=$(openssl rand -base64 48) ${projectName}

# 或使用 docker compose（未设置 JWT_SECRET_KEY 时会直接报错提示）
JWT_SECRET_KEY=$(openssl rand -base64 48) docker compose up -d`
      : `# 运行
docker run -d -p 5173:5173 ${projectName}

# 或使用 docker compose
docker compose up -d`;
  const corsDeployNote =
    backend === 'python'
      ? `### 域名 / HTTPS 反向代理

通过域名提供服务时，浏览器发出的 \`Origin\` 是公网地址。如果前端与 API 跨源访问，
需要把公网来源加入后端 CORS 白名单，否则浏览器会拦截响应：

\`\`\`yaml
services:
  app:
    environment:
      - CORS_ORIGINS=["https://admin.example.com"]   # 多个来源写成 JSON 数组
\`\`\`

修改后重新创建容器：\`docker compose up -d\`（\`restart\` 不会重新读取环境变量）。

`
      : `### 域名 / HTTPS 反向代理

通过域名和 HTTPS 对外提供服务时，浏览器发出的 \`Origin\` 是公网地址，而镜像默认只允许本机开发地址。
必须把公网来源加入后端 CORS 白名单，否则登录等 POST 请求会被 Spring 拒绝为 \`403 Invalid CORS request\`：

\`\`\`yaml
services:
  app:
    environment:
      - APP_CORS_ORIGINS=https://admin.example.com   # 多个域名用逗号分隔
\`\`\`

修改后重新创建容器：\`docker compose up -d\`（\`restart\` 不会重新读取环境变量）。

`;

  const content = `# ${projectName}

一个使用 ${frontendName} 和 ${backendName} 构建的后台管理系统。

## 技术栈

| 层级 | 技术 |
|------|------|
| 前端 | ${frontendMeta[frontend].stack} |
| 后端 | ${backendName} |
| 数据库 | ${backend === 'python' ? 'SQLite (aiosqlite，Alembic 迁移)' : 'SQLite 文件 (Flyway 迁移)'} |
| 认证 | ${backend === 'python' ? 'JWT (PyJWT + bcrypt，登出即失效)' : 'Sa-Token + BCrypt'} |
| 国际化 | ${frontend === 'vue' ? 'vue-i18n' : frontend === 'svelte' ? 'i18next + Svelte store' : 'i18next + react-i18next'}（zh-CN 回退默认 / en，站点默认语言可在系统设置中修改） |
| 部署 | Docker（单镜像：Nginx + 后端） |

## 功能模块

- ✅ 用户登录 / ${backend === 'python' ? 'JWT 认证' : 'Sa-Token 会话认证'}（登录、注册、登出）
- ✅ 仪表盘（统计卡片、近 7 天操作趋势、最近动态、快捷入口）
- ✅ 用户管理（增删改查 + 分页 + 搜索 + 重置密码 + 批量改角色）
- ✅ 角色管理（增删改查 + 分页 + 搜索）
- ✅ 权限总览（只读查看菜单权限 + 操作权限）
- ✅ 菜单与权限（树形表格、分组维护、显示/隐藏、拖拽即保存、跨组移动、菜单下操作权限管理）
- ✅ 系统设置（站点配置、站点默认语言、维护模式、开放注册、人工审核、邮件测试）
- ✅ AI 模型与预设管理（连接测试、分组激活）
- ✅ 审计日志（写操作与权限拦截记录，支持筛选与分页）
- ✅ 数据管理（AES 加密完整导出、同版本完整导入、全局会话失效）
- ✅ 个人中心（修改资料、修改密码）
- ✅ 国际化：中文（回退默认）/ English 运行时切换；站点默认语言在系统设置中配置，用户手动切换后保存在本机并优先；API 错误消息随 Accept-Language 本地化
- ✅ 三端响应式：手机卡片列表 + 抽屉导航、平板图标栏、桌面完整侧边栏（低于 1280 默认收起）
- ✅ 列表体验：列显隐与表格密度（按表记忆）、每页条数、表头吸顶、多选批量、⌘K 命令面板（含最近访问）、表单未保存离开提示
- ✅ 交互细节：外观抽屉（主题 / 侧栏样式 / 折叠方式）、自绘日期时间选择器（月份/星期随语言切换）、明暗主题

## 快速开始

### 开发环境

\`\`\`bash
cd frontend && npm install && cd ..
./dev.sh start
\`\`\`

- 前端: http://localhost:5173
- 后端: http://localhost:8088

${secretNote}
${migrationNote}
### Docker 部署（单镜像）

\`\`\`bash
# 构建镜像
docker build -t ${projectName} .

${dockerRun}
\`\`\`

访问 http://localhost:5173

${corsDeployNote}### 默认账号

> 注意: 默认密码 \`123456\` 仅用于开发调试，生产部署后请立即修改密码。

| 用户名 | 密码 | 角色 |
|--------|------|------|
| admin | 123456 | 管理员 |
| zhangsan | 123456 | 普通用户 |
| lisi | 123456 | 普通用户 |
| wangwu | 123456 | 普通用户 |
| zhaoliu | 123456 | 普通用户 |

### 数据持久化

Docker 部署时 SQLite 数据存放在命名卷 \`app-data\` 中，挂载到容器的 \`/app/data\` 目录。
\`docker compose down\` 后数据仍会保留，重新 \`docker compose up -d\` 后数据不丢失。
如需清理数据，可执行 \`docker compose down -v\` 删除数据卷。

## 项目结构

\`\`\`
${projectName}/
├── frontend/              # 前端 (${frontendName})
├── backend/               # 后端 (${backend === 'python' ? 'FastAPI' : 'Spring Boot'})
├── dev.sh                 # 开发脚本
├── build.sh               # 构建脚本
├── Dockerfile             # Docker 镜像（前端 + 后端 + Nginx）
├── docker-compose.yml     # Docker 编排
├── nginx.conf             # Nginx 配置
└── README.md
\`\`\`

## API 接口

除文件下载接口外，所有接口返回格式：\`{ code: 0, message: "success", data: ... }\`；数据导出成功时直接返回 ZIP 文件。

> 「认证」列中 \`是(权限码)\` 表示需携带 token 且拥有对应权限点；仅标 \`是\` 表示登录即可。

| 方法 | 路径 | 说明 | 认证 |
|------|------|------|------|
| POST | /api/auth/login | 登录 | 否 |
| POST | /api/auth/register | 注册 | 否 |
${backend === 'python' ? '| POST | /api/auth/logout | 登出 | 是 |' : '| POST | /api/auth/logout | 登出 | 否（未登录调用也返回成功） |'}
| GET | /api/users | 用户列表 | 是(users) |
| GET | /api/users/:id | 用户详情 | 是(users) |
| POST | /api/users | 创建用户 | 是(users.create) |
| PUT | /api/users/:id | 更新用户 | 是(users.edit) |
| DELETE | /api/users/:id | 删除用户 | 是(users.delete) |
| PUT | /api/users/:id/reset-password | 重置密码 | 是(users.edit) |
| POST | /api/users/batch-role | 批量设置角色 | 是(users.edit 或 users.assign_role) |
| PUT | /api/users/me | 修改个人资料 | 是 |
| PUT | /api/users/me/password | 修改密码 | 是 |
| GET | /api/roles | 角色列表 | 是(roles) |
| POST | /api/roles | 创建角色 | 是(roles.create) |
| PUT | /api/roles/:id | 更新角色 | 是(roles.edit) |
| DELETE | /api/roles/:id | 删除角色 | 是(roles.delete) |
| GET | /api/permissions | 权限列表 | 是(permissions) |
| POST | /api/permissions | 创建操作权限 | 是(permissions.create) |
| PUT | /api/permissions/:code | 更新操作权限 | 是(permissions.edit) |
| DELETE | /api/permissions/:code | 删除操作权限 | 是(permissions.delete) |
| GET | /api/menus/navigation | 当前用户动态菜单 | 是 |
| GET | /api/menus | 菜单配置（含操作权限） | 是(menus 或 permissions) |
| POST | /api/menus/groups | 创建菜单分组 | 是(menus.create) |
| PUT | /api/menus/groups/:id | 更新菜单分组 | 是(menus.edit) |
| DELETE | /api/menus/groups/:id | 删除菜单分组 | 是(menus.delete) |
| POST | /api/menus/items | 创建菜单项 | 是(menus.create) |
| PUT | /api/menus/items/:code | 更新菜单项（含显示/隐藏） | 是(menus.edit) |
| DELETE | /api/menus/items/:code | 删除菜单项及其操作权限 | 是(menus.delete) |
| PUT | /api/menus/layout | 保存菜单布局 | 是(menus.reorder) |
| GET | /api/dashboard/stats | 仪表盘统计 | 是(dashboard) |
| GET | /api/system/config | 系统配置读取 | 是(settings) |
| PUT | /api/system/config | 系统配置更新 | 是(settings.edit) |
| GET | /api/public/config | 公开配置 | 否 |
| GET | /api/ai-models | AI 模型列表 | 是(ai_models) |
| GET | /api/ai-models/presets | AI 预设列表 | 是(ai_models) |
| GET | /api/audit-logs | 审计日志列表 | 是(audit_logs) |
| POST | /api/data/export | 导出完整数据 | 是(data_management.export) |
| POST | /api/data/import | 创建完整导入任务 | 是(data_management.import) |
| GET | /api/data/import/:id | 查询导入状态 | 一次性任务令牌 |

> 注：创建/更新/删除 \`menu\` 类型权限会被拒绝，菜单权限请通过「菜单与权限」接口维护。\`menu_items.hidden\` 只控制侧边栏显示，不改变权限。

## 开发命令

\`\`\`bash
./dev.sh start        # 启动开发服务
./dev.sh stop         # 停止服务
./dev.sh restart      # 重启服务
./build.sh            # 构建项目
\`\`\`
`;
  return fs.writeFile(path.join(projectPath, 'README.md'), content);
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
