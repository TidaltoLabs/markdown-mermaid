# @tidaltolabs/markdown-mermaid

面向 AI 对话与 Markdown 文档工作台的 **Mermaid 安全渲染核心包**，提供严格静态 XSS 沙箱拦截、ELK 分层布局优先（自动降级 Dagre）、串行渲染队列保护以及高分 SVG/PNG 导出工具。

## 安装

```bash
pnpm add @tidaltolabs/markdown-mermaid
# 可选：若需要前端渲染能力与 ELK 正交分层布局
pnpm add mermaid @mermaid-js/layout-elk
```

## 快速开始

```ts
import {
  renderMermaidSvg,
  validateMermaidSource,
  buildExpandedMermaidSvgDataUrl
} from "@tidaltolabs/markdown-mermaid";

const source = `flowchart TD
  A["数据接入"] --> B["质量校验"]
  B --> C["资产归档"]`;

const check = validateMermaidSource(source);
if (check.ok) {
  const { svg, layoutUsed } = await renderMermaidSvg(source, { preset: "aurora-glass" });
  const { dataUrl } = buildExpandedMermaidSvgDataUrl(svg);
  console.log({ layoutUsed, dataUrl });
}
```

## 核心特性

- **严格 XSS 安全沙箱**：强制 `securityLevel: 'strict'` 并锁定 `secure` 字段，拦截企图改写配置的 `%%{init}%%`、`click javascript:`、`on*=` 与危险 HTML 标签；
- **ELK 布局与优雅降级**：对 `flowchart` / `classDiagram` / `stateDiagram-v2` 默认选用 `@mermaid-js/layout-elk`，未安装 ELK 或极端语法异常时自动无缝回退 `dagre`；
- **并发渲染串行队列**：通过内部 Promise 队列串行执行 `mermaid.initialize` 与 `mermaid.render`，彻底消除同页多图与切主题时的全局状态踩踏；
- **主题预设与 XML 规范化**：内置 `aurora-glass`、`midnight-glass`、`editorial`、`print` 四套主题并支持 `registerMermaidPreset` 扩展，同时提供 SVG ID 作用域隔离与 `<foreignObject>` `<br/>` XML 自闭合修复。

## 许可证

[Apache-2.0](LICENSE)
