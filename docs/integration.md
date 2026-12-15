# markdown-mermaid 跨仓对接与集成指南

本文档说明 `@tidaltolabs/markdown-mermaid@0.1.1` 如何与 Vite 前端应用、`markdown-kit` 下游引擎以及 `agent-kit` 协作。

---

## 1. Vite / Rollup / Webpack 打包指南（`0.1.1` 重要实践）

早期 `0.1.0` 默认内置加载器采用变量拼接 `import(pkg)` 来保持可选依赖体积，但这会导致 Vite 生产打包漏打 `mermaid` 与 `@mermaid-js/layout-elk` chunk，浏览器运行期报 `Failed to resolve module specifier 'mermaid'`。

自 **`0.1.1`** 起，**严禁在业务项目里再手写动态加载器补丁**，直接使用内置静态打包子入口即可：
- **方式 A**：应用初始化入口（如 `main.ts`）调用一次：
  ```ts
  import { setDefaultMermaidLoader } from "@tidaltolabs/markdown-mermaid";
  import { loadMermaidWithElkEngine } from "@tidaltolabs/markdown-mermaid/loader-elk";
  setDefaultMermaidLoader(loadMermaidWithElkEngine);
  ```
  此后全站（包括 `@tidaltolabs/markdown-document` 与 `agent-web-demo`）调用 `renderMermaidSvg` 自动享受静态分块与 ELK 布局。
- **方式 B**：直接从 `@tidaltolabs/markdown-mermaid/loader-elk` 引入 `renderBundledMermaidElkSvg`。

---

## 2. 上下游跨仓对接

- **与 `@tidaltolabs/markdown-stream` & `agent-web-demo` 对接**：`StreamingMarkdownView` 通过 `parseRichStreamSegments` 识别 `mermaid` 代码块后，先调用 `validateMermaidSource(code)` 执行静态语法与 XSS 前置校验并展示代码/状态（如业务宿主需要真机出图，进一步引入 `@tidaltolabs/markdown-mermaid/loader-elk` 调用 `renderBundledMermaidElkSvg` 即可渲染安全 SVG）。
- **与 `markdown-echarts-py` / `markdown-mermaid-py` 对接**：Python 侧产出的源码已经过中文双引号保护与 `ELK_SUPPORTED_DIAGRAM_TYPES` 对齐；前端侧只需保持安全校验对称防御直接输入的裸 Markdown。
- **与 `markdown-document` / `paging-pdf` 对接**：打印主题可直接传 `preset: "print"` 获取黑白打印友好配色，并使用 `normalizeSvgForXml` / `prepareScopedMermaidSvg` 保证 Chromium / Puppeteer 多页 PDF 无 ID 串扰。
