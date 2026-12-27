# Alfred · DeepSeek Harness

把 DeepSeek Harness 网页版接入 Alfred，仅所有者可用；通过 ChatGPT 订阅使用 GPT-6.3，并显示套餐额度。

点开侧栏的 GPT 额度，在账号卡片中查看套餐、剩余额度和重置时间。选择底部的「添加账号」完成设备验证，新账号会标为「使用中」，原账号保留在列表里。点「切换」可让所有会话的后续 GPT 请求使用所选账号。额度用完时由你手动切换。「退出登录」只退出当前账号，「移除」只删除选中的备用账号。

- [需求文档](docs/PRD-v1.0.0.md)：目标、需求状态、取舍、验收清单和待办
- [技术文档](docs/TECH-v1.0.0.md)：结构、安全、接口、测试、发布、回退和排障

维护须知：

- 所有定制都在 `alfred/`。线上运行的是 `package.json` 锁定的 npm 官方版本，不是本仓库 `packages/` 的编译结果。
- 本仓库公开，不要提交真实域名、用户 ID、凭据或对话。本机信息写在不进 Git 的 `LOCAL.md`。
- 改动后至少运行 `bash verify.sh smoke.mjs`、`smoke-chatgpt.mjs` 和 `smoke-picker.mjs`，用法见技术文档第 6 节。
- 不要启用 Harness 自带的 Claude 订阅登录，它会伪装成官方客户端。
