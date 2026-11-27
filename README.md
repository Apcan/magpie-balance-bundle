# Magpie 余额小组件（DSH 插件）

> 在 DeepSeek Harness（DSH）Web 左下角实时显示 **当前会话的实际路由模型 / 上游提供方**，以及该账号的 **积分余额**；每 10 秒自动刷新，带手动刷新按钮和按来源分组的详情弹窗。

这是一个 DSH **UI 插件**（bundle），不是技能。安装后无需任何手动操作——左下角侧栏底部会出现一个小卡片。

---

## 功能

- **实际路由**：按当前会话查询 Magpie 网关 `/v1/magpie/route?session=<当前会话>`，解析真实落点模型，例如 `opencode-zen-free/hy4-flash-free`，并自动映射出实际提供方 / 上游账号（如 `OpenCode Zen Free`）。查询逻辑与 DSH 自带的 `dsh-magpie-route` 插件一致：**按会话**取路由，不是取全局最后一次请求。
- **侧栏小组件**（左下角）：
  - 第一行：圆形图标 + 来源账号 + 套餐标签 + 刷新按钮；
  - 第二行：`实际路由 → <真实模型>`；
  - 下面几行：该账号的积分窗口，格式为 `额度名 · 进度条 · 用量/上限 · 已用% · 重置/耗尽时间`；
  - 该账号查不到积分时显示「暂无积分」。
- **自动刷新**：路由每 **10 秒** 刷新一次；配额在 Host 侧缓存 **60 秒**，避免频繁请求上游。刷新图标可强制立即刷新（绕过缓存）。
- **详情弹窗**：点击小组件弹出，按**来源分组**展示——每个来源显示「N 个账号」，每个账号列出自己的积分窗口；底部附今日用量统计（调用数 / 错误 / 积分 / 成本 / token）和网关状态行。**查不到积分或查询失败的账号直接不展示**，不编造数字。
- **折叠侧栏**：侧栏收成图标栏时，小组件显示一个圆环百分比，提示文字仍含实际路由。
- **安全**：网关密钥只存在于 DSH credential ref `MAGPIE_API_KEY`，由 Host 端解析后经同源路由访问网关；浏览器代码与响应中都不含密钥。同源校验（跨域 403）+ 10 秒请求超时。

## 效果示意

```
左下角小卡片
┌──────────────────────────────────┐
│ ✓  OpenCode Zen Free   Free plan │  ↻
│ 实际路由  opencode-zen-free/hy4-flash-free
│ 暂无积分                          │
└──────────────────────────────────┘
```

点击后弹窗（按来源分组）：

```
Magpie 路由与用量
实际路由  opencode-zen-free/hy4-flash-free
来源
┌─ WorkBuddy            1 个账号 ─────────┐
│ ~.~hei/// · Free plan                   │
│ 积分      ██████████  500/500 · 已用100% · 3天后重置
│ 额外积分   █           431.82/3800 · 已用11.4%
└─────────────────────────────────────────┘
┌─ 商汤小浣熊           1 个账号 ──────────┐
│ 151****0605 · Free                      │
│ 每日额度  ████        1208/2100 · 已用57.5%
└─────────────────────────────────────────┘
今日用量  421 次调用 / 2 错误 / 407 积分 / $0.000
```

> 说明：以上数字为真实接口返回示例，随账号状态变化；未检测到的项不会显示。

---

## 前置条件

1. **DSH Web** 已安装并运行（本文基于 `0.2.2-rc.5`，profile 名 `web`）。
2. Magpie 网关可访问，默认 `http://127.0.0.1:3425`，并已配置某个 provider 走该网关（例如 `providers.magpie.baseURL`）。
3. DSH 的 credential refs 中已设置网关密钥 `MAGPIE_API_KEY`（即在 `$DSH_HOME/.credentials.yaml` 的 `refs:` 下）。插件**不存放、不回显**该密钥。
   - 校验方式：安装后访问 `/magpie-balance/health`，返回中 `keyConfigured` 应为 `true`。

> 没有密钥也能装；只是取不到数据，health 里会显示 `keyConfigured:false`。

---

## 安装到 DSH

### 方法一：插件管理器（推荐）

1. 打开 DSH Web → 顶部 **插件（Plugins）** → **发现 / 添加插件（Add plugin）**。
2. 填入本仓库地址：

   ```
   https://github.com/Apcan/magpie-balance-bundle
   ```

   > DSH 的插件管理器接受托管 Git 仓库 URL（`https://<host>/<owner>/<repo>`）、`git+https://…`、`github:` 等简写，也接受本地绝对路径。

3. 点击安装。插件会注册为 `@local/magpie-balance`，无需重启即可生效（新装 bundle 通常经 HMR 直接激活；若左下角没出现，刷新页面）。
4. 在插件列表确认 `Magpie 余额小组件` 为启用状态。

### 方法二：命令行 / Agent 工具

在 DSH 会话里让 Agent 执行（或你自己在有 `plugin_manager` 的环境执行）：

```
install_bundle  target = https://github.com/Apcan/magpie-balance-bundle
```

若用 Agent 的工具接口，等价于：

```js
plugin_manager({ action: "install_bundle", target: "https://github.com/Apcan/magpie-balance-bundle" })
```

### 方法三：本地目录 / 开发调试

```sh
# 克隆到工作区
git clone https://github.com/Apcan/magpie-balance-bundle.git

# 用插件管理器安装本地目录（target 必须是绝对路径）
# install_bundle target = /absolute/path/to/magpie-balance-bundle
```

本地开发时注意：以 `link:` 方式安装的包，改动 `index.js` / `client.js` **不会**触发 HMR 重载（新装 link 包不在 HMR 监听内）。需要让 profile 的 `cordis.patch.yml` 发生一次变更（例如加一行注释）来触发重载；或移除后重新安装。

> 镜像仓库（内网可达时也可用）：`https://gita.apcan.cn/apcan/magpie-balance-bundle.git`，内容与 GitHub 同步。

---

## 配置方式（三种，任选其一）

插件有两个可配置项：**网关地址** 和 **API Key**。三者可以混用，优先级从高到低是：

```
设置页保存 / profile 配置覆盖  >  环境变量  >  内置默认值
```

| 配置项 | 默认值 | 环境变量 | 凭据引用 |
|---|---|---|---|
| 网关地址 | `http://127.0.0.1:3425` | `MAGPIE_GATEWAY` | — |
| API Key | 无 | `MAGPIE_API_KEY` | `MAGPIE_API_KEY` |

> **API Key 的特殊规则**：DSH 凭据服务里已存储的值**优先于环境变量**。也就是 `.credentials.yaml` 里一旦有 `MAGPIE_API_KEY`，启动时的 `MAGPIE_API_KEY=xxx dsh` 就不生效；要先 `unset`（设置页无法清除，见下文）或删掉该 ref，环境变量才会生效。

---

### 方式一：设置页面（最省事，推荐）

1. 打开 DSH Web → 左下角 **设置**（齿轮）。
2. 在左侧导航找到 **Magpie 余额** 页。
3. 两个字段：
   - **网关地址**：填新地址并点保存；点 **清除网关覆盖** 则删掉 profile 里的覆盖，回退到环境变量/内置默认。
   - **API Key**：留空 = 不修改；填新值 = 写入 DSH 凭据 `MAGPIE_API_KEY`（`credentials.set`）。页面只显示「已配置/来源」，**不显示 Key 本身**。
4. 保存网关后插件会重载生效；保存 Key 立即生效（每次请求都重新解析凭据）。

说明：
- 网关地址通过 `ctx.get('configEditor').edit()` 写入 profile 配置层，**不会**手写你的 `cordis.patch.yml`。
- API Key **只进凭据服务**，不进配置文件、不进浏览器响应、不进任何仓库。
- 设置页有「清除 Key」按钮（内部走 `credentials.unset()`）；清除后回退到环境变量/凭据文件。

### 方式二：环境变量（适合容器 / CI / 不想落盘）

在**启动 DSH 进程之前**设置，改完需要重启或触发插件重载：

```sh
export MAGPIE_GATEWAY=http://127.0.0.1:3425   # 网关地址
export MAGPIE_API_KEY='你的网关key'            # 仅当凭据 ref 未设置时才生效
```

- 网关：插件加载时读 `process.env.MAGPIE_GATEWAY`，优先级高于内置默认、低于设置页/config 覆盖。
- Key：`resolve('MAGPIE_API_KEY')` 内部会读环境变量；但如上所述，凭据里已存值时环境变量被遮蔽。
- 验证：`GET /magpie-balance/settings` 的 `gatewayFromEnv` 为 `true`、`key.source` 为 `env` 时，说明走的是环境变量。

### 方式三：配置文件 / 凭据文件（适合脚本化、批量部署）

**网关地址**：用插件管理器或 `configEditor` 写入 profile 的配置层，例如在 profile 的 `cordis.patch.yml` 加一条覆盖行：

```yaml
- id: magpie-balance
  name: "@local/magpie-balance"
  config:
    pollMs: 10000
    gateway: http://127.0.0.1:3425
```

- `pollMs`（默认 10000，最小 5000）：客户端轮询 / Host 刷新间隔。配额在 Host 另有 60 秒缓存，不会每次都打网关。
- 改完触发一次插件重载；`link:` 安装的包不在 HMR 监听内，单纯改文件不会自动生效。
- 删除 `gateway` 这一行即恢复默认链（环境变量 → 内置地址）。

**API Key**：放进 DSH 凭证文件 `$DSH_HOME/.credentials.yaml` 的 `refs:` 段：

```yaml
refs:
  MAGPIE_API_KEY: 你的网关key
```

- 这是凭据服务管理的存储，设置页写入的 Key 也落在这里。
- 清除：设置页「清除 Key」按钮，或凭据服务的 `credentials.unset('MAGPIE_API_KEY')`，或直接删掉上面这一行。

### 关于缓存

- **配额缓存**：Host 侧内存缓存 60 秒，`/snapshot?fresh=1`（设置页/刷新图标的"立即刷新"）会绕过它强制重取。
- **路由**：按当前会话实时查网关，不缓存；侧栏每 10 秒刷新一次。
- 网关失败时会保留上一次成功的快照并标注「非最新」，不会把缓存当成实时数据冒充。

### 当前取值的完整顺序

**网关地址**：profile 配置 / 设置页保存 → `MAGPIE_GATEWAY` → `http://127.0.0.1:3425`

**API Key**：DSH 凭据 ref（`.credentials.yaml`，含设置页写入）→ 环境变量 `MAGPIE_API_KEY` → 直接读 `.credentials.yaml` 的 `refs:`

**发布的代码/仓库里没有任何 Key 值**，只有引用名 `MAGPIE_API_KEY`。设置页写入的 Key 也只存在本机 DSH 凭据里。

## 工作原理

插件由 Host 半部分和 Client 半部分组成：

- **Host（`index.js`）**
  - 通过 `ctx.get('credentials').resolve('MAGPIE_API_KEY')` 解析密钥（带环境变量与 `.credentials.yaml` 兜底）。
  - 注册同源路由 `/magpie-balance/{health,snapshot}`；跨域返回 403，非 GET/HEAD 返回 405。
  - `snapshot` 接受 `?session=<id>`：优先用客户端传入的当前会话查询 `/v1/magpie/route?session=<id>`，否则回退到最后一次在请求头里看到的会话。
  - 用 `/v1/magpie/quotas` 取各账号额度、`/v1/magpie/usage?period=today` 取今日用量、`/v1/models` 的 `owned_by` 辅助把模型映射到账号来源。
  - 构建「按来源分组」的数据，**跳过**无额度窗口或带 `error` 的账号。
  - 定时器用 `ctx.effect` 托管，`globalThis` 单例守卫防止热重载残留多个定时器。

- **Client（`client.js`）**
  - 在会话级插槽 `conversation.composer.dock` 注入一个不渲染的 `SessionProbe`，拿到当前会话 ID（这就是按会话取路由的关键）。
  - 在 `sidebar.footer.action` 插槽渲染左下角小组件；在 `shell.overlay` 插槽渲染详情弹窗。
  - 组件内样式用 `<style>` 元素随组件挂载/卸载；颜色全部使用 DSH 主题 token `--dsw-alias-*`（带回退值）。
  - 不引入任何 DSH Client 包，直接 `require('react')`。

---

## HTTP 接口

均以同源方式从 DSH Web 根路径访问：

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/magpie-balance/settings` | 设置页读取：当前网关、Key 是否配置/来源（不含值） |
| POST | `/magpie-balance/settings` | 保存设置：`{"gateway":"…","apiKey":"…"}`（空网关清除覆盖；空 Key 不改） |
| GET | `/magpie-balance/health` | 状态：`pollMs`、`gateway`、`session`、缓存信息、`keyConfigured` |
| GET | `/magpie-balance/snapshot` | 路由 + 分组积分 + 今日用量（使用当前/最后会话） |
| GET | `/magpie-balance/snapshot?session=<id>` | 指定会话的路由 |
| GET | `/magpie-balance/snapshot?fresh=1` | 绕过配额缓存强制刷新 |

返回示例（节选）：

```json
{
  "ok": true,
  "route": {
    "empty": false,
    "model": "opencode-zen-free/hy4-flash-free",
    "served": "hy4-flash-free",
    "sourceName": "OpenCode Zen Free",
    "account": { "provider": "opencode-zen-free", "windows": [] }
  },
  "groups": [
    { "name": "WorkBuddy", "count": 1, "accounts": [{ "windows": [ /* ... */ ] }] }
  ],
  "usage": { "calls": 421, "errors": 2, "credits": 407 },
  "fetchedAt": 1795777075666
}
```

---

## 故障排查

| 现象 | 可能原因 / 处理 |
|---|---|
| 左下角没有小组件 | 插件未启用；刷新页面；确认 `sidebar.footer.action` 插槽在你的 DSH 版本存在（本插件基于 `0.2.2-rc.5`）。 |
| 显示「暂无路由」 | 当前会话还没有 magpie 请求记录。发一条消息触发一次路由后再看。 |
| 路由显示但积分是「暂无积分」 | 该账号没有额度窗口，或额度查询失败——按设计不展示。可点开弹窗看其它账号。 |
| `health` 里 `keyConfigured:false` | 在 `$DSH_HOME/.credentials.yaml` 的 `refs:` 下添加 `MAGPIE_API_KEY`。 |
| 网关不可达 | 确认 Magpie 在 `gateway` 配置的地址运行；**注意 key 必须与网关一致**。 |
| 修改代码后不生效 | link 安装的包不在 HMR 监听内；改一次 profile 的 `cordis.patch.yml` 触发重载，或移除后重装。 |
| 弹窗背景透明 / 布局错乱 | 确认浏览器加载了最新 `client.js`（强制刷新页面）；样式走主题 token，主题异常时会用回退色。 |

---

## 目录结构

```
magpie-balance-bundle/
├── package.json          # bundle 清单：patch + client 入口 + 导出
├── cordis.patch.yml      # 插件注册行与默认配置
├── index.js              # Host 半：同源路由、密钥解析、路由/额度聚合、定时器
├── client.js             # Client 半：SessionProbe + 小组件 + 弹窗
├── locale/
│   ├── zh.json           # 中文元数据（插件列表显示名/描述）
│   └── en.json           # 英文元数据
├── icon.svg              # 插件图标
├── README.md             # 本文档
└── .gitignore
```

---

## 卸载

在插件管理器中禁用并移除 `@local/magpie-balance` 即可；不会修改你的 DSH 配置或网关数据。

## 许可

MIT。仅供个人/自用场景，按你所在服务的条款使用。
