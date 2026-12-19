# @tidaltolabs/markdown-mermaid

[![License](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE)

面向 AI 对话与 Markdown 文档工作台的 **Mermaid 安全渲染核心包**（当前锁步版本 `0.8.1`），提供严格静态 XSS 沙箱拦截、ELK 分层正交布局优先（自动优雅降级 Dagre）、串行渲染队列隔离保护、`./studio` 交互辅助，以及解决 Vite/Rollup 生产打包拆分的静态导入入口 `./loader` 与 `./loader-elk`。

## 核心特性

- **严格 XSS 安全沙箱**：强制 `securityLevel: "strict"` 并锁定 `secure` 字段，拦截 `%%{init}%%` 安全域篡改、`click javascript:`/`https?:`、`on*=` 与危险 HTML 标签（字符上限 `MAX_MERMAID_SOURCE_CHARS = 50_000`）。
- **静态字面量打包入口（`0.1.1` 新增，彻底解决 Vite 生产漏包）**：提供 `@tidaltolabs/markdown-mermaid/loader` 与 `@tidaltolabs/markdown-mermaid/loader-elk` 子导出，使 Vite / Rollup / Webpack 能准确识别 `mermaid` 与 `@mermaid-js/layout-elk` 并拆分为独立按需 chunk；同时支持 `setDefaultMermaidLoader` 全局注册。
- **ELK 布局与无缝降级**：对 `flowchart` / `classDiagram` / `stateDiagram-v2`（`ELK_COMPATIBLE_TYPES`）默认选用 `@mermaid-js/layout-elk`，未安装 ELK 或极端语法异常时自动无缝回退 `dagre`。
- **并发渲染串行队列**：内部 Promise 队列串行化 `mermaid.initialize` 与 `mermaid.render`，彻底消除同页多图与切换主题时的全局状态踩踏。
- **主题预设与 SVG XML 规范化**：内置 `aurora-glass`、`midnight-glass`、`editorial`、`print` 四套主题并支持 `registerMermaidPreset` 扩展，提供 SVG ID 作用域隔离、LightBox 放大 Data URL 与 PNG 光栅化导出工具。

## 安装

```bash
pnpm add @tidaltolabs/markdown-mermaid@^0.8.1

# 浏览器渲染依赖（按需二选一或全装）
pnpm add mermaid                     # 基础 Dagre 渲染
pnpm add mermaid @mermaid-js/layout-elk  # 启用 ELK 正交分层布局
```

## 快速上手

### 1. Vite / Rollup 前端推荐用法（静态分包入口）

```ts
import { validateMermaidSource, buildExpandedMermaidSvgDataUrl } from "@tidaltolabs/markdown-mermaid";
// 若已安装 @mermaid-js/layout-elk 使用 /loader-elk；仅安装 mermaid 则使用 /loader
import { renderBundledMermaidElkSvg } from "@tidaltolabs/markdown-mermaid/loader-elk";

const source = `flowchart TD
  A["数据接入"] --> B["质量校验"]
  B --> C["资产归档"]`;

const check = validateMermaidSource(source);
if (check.ok) {
  const { svg, layoutUsed } = await renderBundledMermaidElkSvg(source, { preset: "aurora-glass" });
  const { dataUrl } = buildExpandedMermaidSvgDataUrl(svg);
  console.log({ layoutUsed, dataUrl });
}
```

### 2. 全局注册默认 Loader（适配下游统一调用 `renderMermaidSvg`）

```ts
import { renderMermaidSvg, setDefaultMermaidLoader } from "@tidaltolabs/markdown-mermaid";
import { loadMermaidWithElkEngine } from "@tidaltolabs/markdown-mermaid/loader-elk";

setDefaultMermaidLoader(loadMermaidWithElkEngine);
const { svg } = await renderMermaidSvg("sequenceDiagram\nA->>B: ping");
```

## 文档导航

- [完整 API 与参数参考](docs/api-reference.md)
- [跨仓对接与 Vite 集成指南](docs/integration.md)

## 本地验证

```bash
pnpm install --frozen-lockfile
pnpm run verify
```

## 开源协议

[Apache-2.0](LICENSE)
