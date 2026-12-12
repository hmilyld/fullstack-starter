import fs from 'fs-extra';
import path from 'path';

import type { BackendType, FrontendType } from '../types.js';

// ── Dockerfile（单镜像：Nginx + 后端）────────────────────

export function generateDockerfile(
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
RUN npm ci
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
# uv 固定版本，避免同一 Dockerfile 在不同时间构建出不同解析结果
ARG UV_VERSION=0.12.16
RUN pip install --no-cache-dir --upgrade pip && \\
    pip install --no-cache-dir "uv==\${UV_VERSION}"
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
RUN npm ci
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
BACKEND_PID=$!

# 启动 Nginx（后台）
nginx -g "daemon off;" &
NGINX_PID=$!

# 任一进程退出就停掉另一个：否则后端崩了 Nginx 仍在对外提供页面，接口全部 502，
# 从外部看就像"卡住不动"。ash 没有可移植的 wait -n，因此用轮询看护进程。
(
  while kill -0 "$BACKEND_PID" 2>/dev/null && kill -0 "$NGINX_PID" 2>/dev/null; do
    sleep 1
  done
  kill -TERM "$BACKEND_PID" "$NGINX_PID" 2>/dev/null || true
) &
WATCHDOG_PID=$!

# 容器停止时把信号转给两个子进程，避免 java 被直接 SIGKILL
trap 'kill -TERM "$BACKEND_PID" "$NGINX_PID" "$WATCHDOG_PID" 2>/dev/null || true; exit 0' TERM INT

STATUS=0
wait "$BACKEND_PID" || STATUS=$?
wait "$NGINX_PID" || STATUS=$?
exit "$STATUS"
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

export function generateDockerCompose(projectPath: string, backend: BackendType): Promise<void> {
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

export function generateDockerignore(projectPath: string): Promise<void> {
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

export function generateNginxConf(projectPath: string): Promise<void> {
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
