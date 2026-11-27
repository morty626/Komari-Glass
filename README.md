# Komari Glass 双栈

基于 [Komari Glass](https://github.com/imengying/Komari-Glass)。首页服务器卡片可分别显示电信、移动、联通的 IPv4 和 IPv6 延迟与丢包率。

默认按节点的任务名称匹配，例如“浙江移动 IPv4”和“浙江移动 IPv6”。自定义名称可在主题设置的六个输入框中按运营商和协议填写完整任务名。填写任意一项后仅展示手动绑定的线路。整小时探测均失败时显示“超时”，没有采样时显示“—”。关闭“启用三网延迟”可切回平均值。

主题使用独立标识 `GlassDualStack`，可与原版 Glass 并存。

![Komari Glass 预览](public/preview.png)

技术栈：`bun` + `TypeScript` + `React` + `Next.js`。

开发环境需要 Bun 1.4.2 和 Node.js 24，由 Bun 运行脚本、Next.js CLI 使用官方 Node 运行时。

## 开发

```bash
# 安装依赖
bun install

# 本地开发
bun run dev
```

## 构建与安装

```bash
bun run build
```

会生成：

- `dist/` — 静态站点（含 `index.html`）
- `release/komari-theme-glass-v*.zip` — 可直接上传到 Komari 的主题包

在 Komari 后台：**主题 → 上传 ZIP → 启用**。

### ZIP 结构

```
komari-theme-glass-xxx.zip
├── komari-theme.json
├── preview.png
└── dist/
    ├── index.html
    └── ...
```


## 兼容性

- 目标服务端：**Komari 1.3.0+**
- 数据接口：`/api/rpc2`、`/api/clients`（WS）
- 特殊路径不接管：`/admin`、`/terminal` 仍由官方界面处理
- 页脚保留：`Powered by Komari Monitor.`

## License

[MIT](LICENSE)
