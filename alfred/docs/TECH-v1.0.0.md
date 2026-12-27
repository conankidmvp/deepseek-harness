# Alfred · DeepSeek Harness 技术文档 v1.0.0

更新：2026-12-25。需求与状态见 [PRD-v1.0.0.md](PRD-v1.0.0.md)。

本仓库是公开的。真实域名、用户 ID、备份位置和线上版本写在本机的 `alfred/LOCAL.md`（不进 Git）。下文用 `alfred.example.com` 代替真实域名。

## 1. 总体结构

```mermaid
flowchart LR
  B[浏览器] -->|HTTPS| N[nginx]
  N -->|校验登录| L[Alfred 登录服务 :18791]
  N -->|/admin/dsh/| G[bridge.mjs :28831]
  G -->|确认是所有者| L
  G -->|随机端口| D[Harness 网页服务]
  D --- P[ChatGPT 插件]
  P -->|登录 / 额度| O[OpenAI]
  D -->|模型请求| O
  D --- S[(数据目录)]
```

- 运行的是 npm 官方发行版 `@deepseek-ai/dsh`，版本锁定在 `package.json`，**不是**从本仓库的 `packages/` 编译的。改 `packages/` 不影响线上。
- 所有定制都在 `alfred/` 目录里。

## 2. 文件说明

| 文件 | 作用 |
|---|---|
| `bridge.mjs` | 启动 Harness，校验身份，转发 HTTP 和 WebSocket |
| `plugin/index.js` | 插件服务端：登录、续期、读取额度、接口 |
| `plugin/client.js` | 插件网页端：额度标签和面板，中英文 |
| `chatgpt.patch.yml` | 向 Harness 注册 GPT-6.3 模型和插件 |
| `dsh.inc`、`http.inc` | nginx 路由和 WebSocket 映射 |
| `portal.patch` | Alfred 首页入口的改动参考，域名需替换 |
| `service.json` | Alfred 服务中心的登记信息，导入功能尚未启用 |
| `verify.sh`、`smoke*.mjs`、`chatgpt.test.patch.yml` | 隔离测试 |

## 3. 身份与访问控制

每个请求依次经过两道检查：

1. nginx 用 `auth_request /_alfred_session` 确认已登录 Alfred。
2. `bridge.mjs` 调用登录服务的 `/identity/v1/me`，要求角色是 `admin`，并且 uid 等于 `private.json` 里的 `owner_uid`。

其他规则：

- Host 必须与配置的域名一致。写请求和 WebSocket 必须带同源的 `Origin`，跨站请求返回 403。
- WebSocket 建立后，每 15 秒重新确认身份，失败就断开。
- Harness 启动时会输出一次性访问令牌。`bridge.mjs` 用它换成内部 Cookie，两者都不发给浏览器，也不写入日志。
- 转发时只保留白名单里的请求头和响应头。

**安全边界**：Harness 以当前系统用户运行。独立的 HOME 不是沙箱。它自带的工作区限制和审批能拦住常规越界操作，但插件拥有完整权限，只安装可信插件。

## 4. ChatGPT 插件

### 4.1 登录

使用 pi-ai 的 OpenAI 设备代码登录，验证成功后才替换当前凭据：

1. 页面请求 `?action=login`，插件取得网址和验证码。
2. 所有者在自己的浏览器里确认，最长等待 15 分钟。
3. 凭据写入 `.dsh/.credentials.yaml`（权限 0600）。当前账户使用 `llm-pi-ai/openai-codex`，备用账户使用 `alfred-chatgpt/account-<id>`。切换时先保存原账户，再替换当前记录。账户按用户与工作区区分。
4. 如果默认模型仍是 `deepseek-official`，改为 `openai-codex / gpt-6.3-astra`，推理强度 `medium`。

额度读取前，如果凭据将在 1 分钟内过期，插件会先续期。续期使用 Harness 凭据库的锁，避免和模型请求同时续期。

### 4.2 额度

- 来源：`https://chatgpt.com/backend-api/wham/usage`。这是**未公开的接口**，可能随时变化。
- 只提取套餐名、已用比例、窗口长度和重置时间，格式不符就丢弃。
- 服务端缓存 45 秒，手动刷新最短间隔 5 秒。页面可见时每 60 秒更新一次，登录等待期间每 2 秒更新一次。
- 失败时保留上次的数字并提示，不影响对话。

### 4.3 接口

地址 `/admin/dsh/api/alfred/chatgpt`，受第 3 节的检查保护。

| 请求 | 作用 |
|---|---|
| `GET` | 返回登录状态、模型、当前额度、登录进度和各账户的标识、邮箱（如有）、套餐、额度与选中状态 |
| `GET ?refresh` | 同上，并尽量重新读取额度 |
| `POST ?action=login` | 开始登录 |
| `POST ?action=cancel` | 取消登录 |
| `POST ?action=activate&id=<id>` | 切换到指定账户 |
| `POST ?action=forget&id=<id>` | 移除指定备用账户 |
| `POST ?action=logout&id=<id>` | 退出当前账户，其他账户保留 |

`POST` 必须带 `Content-Type: application/json`。返回内容不含任何令牌。

## 5. 运行环境

| 项目 | 位置 |
|---|---|
| 根目录 | `/opt/homebrew/var/alfred-dsh` |
| 各版本 | `<根目录>/<提交号前 8 位>/` |
| 配置 | `<根目录>/private.json`（0600） |
| 数据 | `<根目录>/state/`（0700），含对话、设置和凭据 |
| 日志 | `<根目录>/out.log`、`error.log` |
| 后台任务 | launchd `local.alfred.dsh` |

`private.json` 格式：

```json
{"origin":"https://alfred.example.com","owner_uid":"<所有者 uid>","state":"/opt/homebrew/var/alfred-dsh/state"}
```

端口都只监听 127.0.0.1：

| 端口 | 用途 |
|---|---|
| 28831 | 线上 bridge |
| 28836 | 测试用登录服务 |
| 28833 | 测试用 nginx |
| 28834 | 测试用额度接口 |
| 28835 | 测试用 bridge |

## 6. 测试

需要 Node、nginx、一份 playwright-core 和 Chromium。

```bash
cd alfred
npm ci --workspaces=false
export PLAYWRIGHT_CORE=/绝对路径/playwright-core
export CHROME=/绝对路径/chrome-headless-shell
bash verify.sh smoke.mjs          # 访问控制、页面和 WebSocket
bash verify.sh smoke-chatgpt.mjs  # 双账户额度、切换、移除、登录、取消、退出
bash verify.sh smoke-picker.mjs   # 选择模型、手机布局
```

每套测试最后显示 `PASS` 才算通过。

- 测试使用假凭据和仓库下的 `.tmp-files/alfred-test/home`，每次运行都会清空该目录，不接触线上数据。
- `smoke-chatgpt.mjs` 会向 OpenAI 真实申请一个验证码，然后取消。
- 测试不发送模型请求。真实对话按 PRD 第 5 节人工验收。

## 7. 发布

发布会重启 Harness，正在运行的任务会中断。先确认没有任务在跑。

1. 三套测试通过，提交代码。
2. 建立新版本目录，不覆盖旧版本：

   ```bash
   cd alfred
   D=/opt/homebrew/var/alfred-dsh; H=$(git rev-parse --short=8 HEAD)
   umask 077; test ! -e $D/$H && mkdir $D/$H
   cp -p bridge.mjs package*.json service.json dsh.inc http.inc chatgpt.patch.yml $D/$H/
   cp -R plugin $D/$H/ && cp -cR node_modules $D/$H/
   ```

3. 备份 `~/Library/LaunchAgents/local.alfred.dsh.plist`。
4. 把 plist 里 `ProgramArguments` 的第 2 项改为新版本的 `bridge.mjs`。用 Python 的 `plistlib` 改，**不要用** `plutil -replace ProgramArguments.1`，它会插入一项而不是替换。
5. 停止服务，等 28831 端口释放，备份 `state/`，清空两个日志，再启动：

   ```bash
   launchctl bootout gui/$(id -u)/local.alfred.dsh
   launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/local.alfred.dsh.plist
   ```

6. 检查：
   - `out.log` 出现 `ready`。
   - `error.log` 里**没有** `did not activate`。`ready` 只说明 Harness 启动了，不代表插件已加载。
   - 未登录访问返回 401（直连 bridge）或跳转到登录页（经过 nginx）。
   - 会话文件数量没有减少。

只有 `dsh.inc` 或 `http.inc` 变化时才需要改 nginx，改完先 `nginx -t` 再重载。

**回退**：把 plist 指回旧版本目录，重启服务。`state/` 保持不动，不要用旧备份覆盖新对话。如果升级过 Harness 版本，先确认旧版能读取新数据。

## 8. 升级 Harness

1. 修改 `package.json` 里 `@deepseek-ai/dsh` 的版本，运行 `npm install --workspaces=false`。
2. 重点检查插件依赖的部分：`webServer`、`authorization`、`credentials`、`agentDefaultModel` 服务，`sidebar.footer.action` 和 `conversation.session.header.utilities` 两个界面位置，以及 `@earendil-works/pi-ai` 的 `openai-codex` 模块。
3. 跑完三套测试再发布。Harness 仍是预览版，插件接口可能变化。

## 9. 故障排查

| 现象 | 原因与处理 |
|---|---|
| 页面正常，但没有“登录 ChatGPT” | 查 `error.log` 有没有 `did not activate`。Harness 从数据目录向上查找插件，`bridge.mjs` 启动时会在 `state/node_modules/@alfred/` 建链接，检查链接是否指向当前版本 |
| 服务反复重启，提示 `not valid JSON` | plist 参数错位，把脚本当成了配置文件。见第 7 节第 4 步 |
| `EADDRINUSE 28831` | 旧进程没退出，或测试误用了线上端口 |
| `unknown option '--patch'` | `--patch` 必须放在 `web` 之后、其他参数之前 |
| 登录提示未启用 | 在 ChatGPT 安全设置里允许设备代码登录 |
| 额度显示“暂时读取失败” | 网络问题，或额度接口已变化；对话不受影响 |
| 返回 403 | 当前账号不是 `owner_uid`，或请求来自其他网站 |
| 返回 503 | Harness 还没启动完，或登录服务不可用 |

## 10. 已知限制

- 数据目录还没有纳入每日备份。
- 首页入口和 nginx 路由已在 Alfred 仓库的 `main` 分支。从更早的分支生成首页或发布 nginx，会丢掉入口和路由。
- 模型列表目前只登记了 `gpt-6.3-astra`。增加模型时改 `chatgpt.patch.yml`，并先确认订阅可用。
- 真实模型对话、凭据自动续期和真实额度，截至本版还没有验收。
