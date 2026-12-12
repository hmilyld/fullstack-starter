import fs from 'fs-extra';
import path from 'path';

import type { BackendType, FrontendType } from '../types.js';

// ── README.md ─────────────────────────────────────────────

export function generateReadme(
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
