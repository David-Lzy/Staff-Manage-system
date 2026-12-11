# Staff Studio

**从一份大学时代的 C++ 练习，到一间大家共同维护的数字办公室。**

Staff Studio 是一个中文优先、支持手机的员工管理作品：C++20 后端、React 网页、PostgreSQL 共享数据，以及能够引用数据来源的 AI 助手。保留原项目的 Git 历史和 [原始源码](legacy/)，展示一次完整的工程演进。

> **共享演示**：无需注册，所有访客都能新增、编辑、删除和恢复虚构员工。修改互相可见，请勿填写真实个人信息。AI 需要单独配置真实模型密钥；未配置时会明确提示，不使用伪造回答。

![Staff Studio 总览](docs/screenshots/overview.png)

## 可以体验什么

| 能力 | 实现 |
| --- | --- |
| 员工档案 | 关键词检索、部门与状态筛选、分页、编辑、共享回收站 |
| 部门空间 | 六个部门的人员分布、岗位构成、在职/休假/离职统计 |
| 合同看板 | 已到期、未来 30 天到期、履约中、无固定期限；到期日当天仍有效 |
| 共同编辑 | 匿名访客、真实操作动态、10 秒自动刷新、版本冲突与草稿保留 |
| AI 助手 | 受限只读查询、数据库统计、可展开的来源快照、真实查询时间 |
| 工程质量 | 版本化迁移、参数化 SQL、事务审计、OpenAPI、生成的前端类型、自动化测试 |

首启创建 60 位虚构员工。数据保存在 PostgreSQL，刷新、重新部署和重复执行迁移不会重新播种或覆盖访客修改。固定六个部门作为首版展示范围；不包含真实企业的账号权限、薪资、考勤或多租户功能。

总览及员工列表截图来自本地运行的真实应用，尚未代表已完成公网发布。

## 本地启动

需要 Docker Engine 和 Docker Compose。项目提供单个生产镜像，前端资源由 C++ 后端同域提供。

```bash
docker compose up -d --build
curl --fail http://localhost:3000/healthz
```

浏览器在本机打开 `http://localhost:3000`。这是本地开发地址，不是公网部署地址。开发数据库仅绑定主机回环端口 `55432`，使用本地测试专用的 trust 认证；生产连接必须提供独立数据库凭据并启用 TLS。

复制 `.env.example` 为 `.env` 可以配置模型、时区和来源地址。密钥仅保存在未提交的本地配置或托管平台的环境设置中。生产模式验证 PostgreSQL 服务器证书与主机名；建议使用 Neon 的 **direct connection**。

| 配置 | 默认 / 说明 |
| --- | --- |
| `DATABASE_URL` | 原生运行及生产部署必填；Compose 自动设置本地数据库 |
| `PORT` | `9000`；托管平台可覆盖 |
| `APP_ENV` | 镜像默认 `production`；本地 Compose 显式使用 `development` |
| `PUBLIC_ORIGIN` | 本地 `http://localhost:3000`；Render 自动读取 `RENDER_EXTERNAL_URL`；自定义域名须填写其 HTTPS origin，不含路径与末尾斜杠 |
| `APP_TIMEZONE` | `Australia/Adelaide`；控制业务日期、提醒和全站每日额度 |
| `AI_API_KEY` | 不默认提供；缺失时员工管理仍可用 |
| `AI_MODEL` | `gpt-4.1-mini`，可替换为支持 Chat Completions JSON 输出的模型 |
| `AI_BASE_URL` | `https://api.openai.com/v1`；生产要求 HTTPS |
| `AI_DAILY_LIMIT` | `100` 个问题/业务日；每题最多两次模型请求，失败尝试也计入额度 |
| `AI_TIMEOUT_MS` | 每次模型调用 `20000` 毫秒，最大 `60000` |
| `SSL_CERT_FILE` | 可选的可信 CA bundle，用于受信企业代理；不关闭 TLS 验证 |

## 开发与测试

云环境已提供 Node.js 24、Python 3 和 Docker 时：

```bash
./scripts/setup-cloud.sh    # 安装锁定的前端依赖，构建后端并执行单元测试，构建生产镜像
./scripts/start.sh          # 启动可持久化的本地共享演示
./scripts/test.sh --skip-build
```

云环境的 HTTPS 代理证书通过 BuildKit secret 只在构建步骤中挂载。`scripts/build-image.sh` 自动使用当前环境的 `CODEX_PROXY_CERT`，也支持显式设置 `BUILD_CA_BUNDLE`。`scripts/start.sh` 为本地模型请求额外挂载当前可信 CA，配置仅写入被忽略的 `.local/`；不把代理证书复制进发布镜像，不关闭 TLS 验证。普通 Render / CI 构建直接使用原始 Dockerfile。

测试脚本创建独立 Compose 项目、临时 PostgreSQL 和明确标记的模型测试替身，退出时只清理自己的测试容器与测试数据，不触碰开发演示数据库。宿主机需要 Chromium，或先在 `frontend` 中运行 `npx playwright install --with-deps chromium`。

单独进行前端开发：

```bash
cd frontend
npm ci
npm run dev
```

Vite 在端口 `5173` 提供热更新，并将 `/api` 转发到已启动的本地 Docker 服务 `http://localhost:3000`。原生后端可使用 `STAFF_API_ORIGIN=http://localhost:9000 npm run dev` 覆盖目标，并让后端的 `PUBLIC_ORIGIN` 与目标一致。使用 Docker 的 `build-base` 阶段或按照 Dockerfile 安装依赖，通过 `cmake -S backend -B build && cmake --build build` 编译原生后端。原生运行需设置 `DATABASE_URL`、`PUBLIC_ORIGIN`，默认从仓库根目录加载迁移。

测试包含：

- C++：真实日历日期、中文字段长度、合同边界、员工编号、分页、版本号及 AI 工具白名单。
- HTTP + PostgreSQL：共享增删改查、并发冲突、事务日志、回收站、SQL 注入字符串、跨站来源拒绝。
- AI 测试替身：真实数据库来源、引用校验、无结果、非法工具、模型故障、超时、访客限额和跨访客全站限额。
- Playwright：双访客同步与草稿保留、删除恢复、各页面导航、搜索空状态、AI 未配置提示、手机布局。
- 重复迁移及容器重启后的记录持久性。

**测试替身通过不代表真实模型已验证。** 实际密钥配置完成后，可通过 `RUN_LIVE_AI=1 STAFF_LIVE_AI_URL=<实际服务根地址> python3 tests/integration.py LiveAI` 执行只读真实模型检查。默认此项明确跳过。

GitHub Actions 执行接口类型漂移检查、前端构建、Docker 中的 C++ 测试、真实数据库集成测试与浏览器测试。浏览器失败截图和 trace 会作为 CI artifact 保留。

## 架构与部署

```mermaid
flowchart LR
    Visitor[浏览器 · React / TypeScript] -->|同域 REST| Server[C++20 / Drogon]
    Server -->|参数化查询与事务| DB[(PostgreSQL)]
    Server -->|受限查询计划与结果解读| Model[模型 API]
    Model -->|回答与来源编号| Server
```

- [接口契约](docs/openapi.yaml)：所有 API 和响应类型，前端通过 `npm run generate:api` 生成 TypeScript。
- [架构与关键约定](docs/architecture.md)：数据模型、并发、时区、AI 证据及运行边界。
- [公网部署指南](docs/deployment.md)：Render Docker 服务 + Neon PostgreSQL，真实 HTTPS 验收步骤。
- [Render Blueprint](render.yaml)：导入后在平台中填写数据库与模型配置；不会替你创建付费资源。

公网发布需要你账户中的托管平台授权、数据库和模型配置。仓库中的 Blueprint 与本地截图不代表网站已经发布；实际访问地址由部署平台创建后提供。

## 历史与边界

原始提交来自 2015 年，原版三份源码保持字节不变，移入 `legacy/`。旧版是 Windows 控制台练习，存在编译与业务缺陷，仅作学习历史存档；新版不依赖 Wine，不读取旧版二进制数据库。

这个版本选择小而完整的架构：一个 Web 服务、一套数据库、少量可验证的 AI 工具。公开共享意味着任何访客都可能修改记录；它用于学习和展示，不应直接接入真实企业员工信息。

![员工档案](docs/screenshots/employees.png)
