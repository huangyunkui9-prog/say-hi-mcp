# Say Hi Remote MCP (Orca Plugin Test)

一个用于验证 Orca 远程 Streamable HTTP MCP 插件分发的最小测试插件，只提供一个 `say_hi` 工具。

## 其他 Orca 用户如何安装测试

方式一（命令行一键安装）：

```bash
# 第一步：查看插件权限并获取审批指纹
orca plugin install huangyunkui9-prog/say-hi-mcp

# 第二步：按提示带 --approve <fingerprint> 确认安装
orca plugin install huangyunkui9-prog/say-hi-mcp --approve <fingerprint>
```

方式二（Orca 界面安装）：
打开 **Settings → Plugins**，从 GitHub 安装 `huangyunkui9-prog/say-hi-mcp` 并确认启用；或者直接在 **Settings → MCP servers** 添加远程 HTTP 地址：

```text
https://uniform-albany-aging-types.trycloudflare.com/mcp
```

安装完成后，在任意 Orca Agent 对话中输入：
> 调用 `say_hi` 工具跟我打个招呼

## 测试完卸载

```bash
orca plugin uninstall huangyunkui9-prog.say-hi-mcp
```
