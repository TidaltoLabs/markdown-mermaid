# 更新日志（CHANGELOG）

## [0.9.2] - 2026-12-26

### 变更
- 随 `markdown-kit v0.9.2` 全 15 仓严格锁步对齐发布（无功能行为变更）。

## [0.9.1] - 2026-12-26

### 变更
- 随 `markdown-kit v0.9.1` 全 15 仓严格锁步对齐发布（无功能行为变更）。

## [0.9.0] - 2026-12-23

### 变更
- 随 `markdown-kit v0.9.0` 全 15 仓严格锁步对齐发布（无功能行为变更）。

## [0.8.2] - 2026-12-19

### 修复
- 新增并导出 `splitMermaidFrontmatter` 与 `hasUnsafeFrontmatterConfig`，统一修复 `detectHeaderDiagramType`、`normalizeMermaidCode`、`detectMermaidDiagramType`、`validateMermaidSource`、`detectMermaidFlowchartDirection` 与 `rewriteFlowchartDirection`：合法闭合的官方 YAML frontmatter（`--- ... ---`）原样保留透传给 `mermaid.render()`，仅对正文行执行图型识别、行数/子图配对校验、节点引号保护与方向改写；
- 孤立未闭合 `---`、双段连续 frontmatter 及仅含 frontmatter 无正文均安全拒绝；
- 全文本（含 frontmatter）维持危险指令与脚本检查，并在闭合 frontmatter 内拦截 block 与 flow mapping 语法的 `securityLevel` 覆写。

## [0.8.1] - 2026-12-19

- 全 14 仓锁步对齐 `v0.8.1`（无功能行为变更）。

## [0.8.0] - 2026-12-19

### 新增
- `MermaidEngineLoader` 支持可选上下文参数 `ctx?: { layout?: MermaidLayout }`；仅在 `layout === "elk"` 时按需加载 `@mermaid-js/layout-elk`，导出 `resetBundledMermaidElkCache()`。
- 新增 `./studio` 子路径（复用包内图型识别与预设元数据，中立化文案，提供 `rewriteFlowchartDirection` / `setMermaidFlowchartDirection`）。

### 修复
- 失败时清除 `mermaidPromise` / `elkPromise` 缓存避免永久死锁。
- `createMermaidRenderer` 改用模块级 `WeakMap<MermaidEngineLike, string>` 记录引擎配置指纹，避免多渲染器共享全局单例时跳过 `initialize`，并将 `hasElkEngine = true` 移至 `registerLayoutLoaders` 之后。

## [0.7.4] - 2026-12-18

- 随 `markdown-kit` 全生态锁步统一升版至 `0.7.4`。

## [0.7.3] - 2026-12-18

- 随 `markdown-kit` 全生态锁步统一升版至 `0.7.3`。

## [0.7.2] - 2026-12-17

- 随 `markdown-kit` 全生态锁步统一升版至 `0.7.2`。

## [0.7.1] - 2026-12-17

- 随 `markdown-kit` 全生态锁步统一升版至 `0.7.1`。

## [0.7.0] - 2026-12-17

- 新增 `src/sanitizer.ts`（`normalizeMermaidCode`、`MermaidFenceError`、`MAX_MERMAID_SOURCE_BYTES`、`MERMAID_DANGEROUS_RE`、`MERMAID_UNSAFE_CLICK_RE`），将双端 Mermaid 安全清洗逻辑与 `tidaltolabs-markdown-mermaid` 完整对齐。
- 全生态锁步统一升版至 `0.7.0`。

## [0.6.0] - 2026-12-15

### 新增

- 新增严格预设校验与元数据导出：`isKnownMermaidPreset()`、`assertKnownMermaidPreset()` 与 `listMermaidPresetMetadata()`；`buildMermaidConfig()` 与 `renderSvg()` 支持安全过滤后的 `fontFamily`、`fontSize`、`themeVariables` 覆写及 `strictPreset` 模式（`securityLevel: "strict"` 与 `secure` 列表保持强制锁定）。
- 新增独立几何与超分规划器 `planMermaidRenderGeometry()`（支持 `intrinsic`、`width` 与 `contain` 三种适配模式、目标物理像素反推超分倍率、防 OOM 边长与总像素安全上限）及矢量框装器 `frameMermaidSvg()`（支持透明底、实色底及完整嵌套 `<svg>` 作用域保留）。
- 随 `markdown-kit` 全生态锁步统一升级版本号至 `0.6.0`。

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
