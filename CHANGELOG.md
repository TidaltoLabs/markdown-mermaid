# 更新日志（CHANGELOG）

## [0.1.1] - 2026-12-15

### 优化与新增
- 标记 `"sideEffects": false` 并将默认渲染实例改为惰性初始化，新增 `setDefaultMermaidLoader()`，确保仅导入校验或 SVG 工具的零 peer 宿主可完整 Tree-shaking；
- 新增独立子路径导出 `@tidaltolabs/markdown-mermaid/loader`（静态 `import("mermaid")`）与 `@tidaltolabs/markdown-mermaid/loader-elk`（静态 `import("mermaid")` + `import("@mermaid-js/layout-elk")`），彻底解决 Vite / Rollup / Webpack 生产打包拆包问题并兼容未安装 ELK 的宿主；
- 优化默认动态导入错误提示，明确指引打包器消费方使用官方子路径加载器。

## [0.1.0] - 2026-12-11

### 新增
- 发布 `@tidaltolabs/markdown-mermaid` 首个正式版本；
- 提供 8 种 Mermaid 图型识别、`validateMermaidSource` 静态 XSS 沙箱校验、`createMermaidRenderer` 串行队列懒加载引擎（ELK 优先、异常或未装自动降级 Dagre）；
- 提供 4 套内置主题预设（`aurora-glass` / `midnight-glass` / `editorial` / `print`）、自定义预设注册及严格 XML/DataURL/PNG 导出工具。
