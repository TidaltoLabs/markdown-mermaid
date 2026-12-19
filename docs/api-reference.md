# markdown-mermaid 完整 API 与参数参考

本文档列出 `@tidaltolabs/markdown-mermaid@0.8.1` 主入口与 `./loader`、`./loader-elk`、`./studio` 子路径导出的全部类型、函数与预设接口。

---

## 1. 静态校验与常量 (`validator.ts`, `types.ts`)

| 导出符号 | 类型 / 签名 / 值 | 说明 |
|---|---|---|
| `MAX_MERMAID_SOURCE_CHARS` | `50_000` | 单张 Mermaid 源码最大允许字符数 |
| `ELK_COMPATIBLE_TYPES` | `Set(["classDiagram", "flowchart", "stateDiagram-v2"])` | 优先触发 ELK 分层布局的图型集合 |
| `MermaidDiagramType` | `"flowchart" \| "mindmap" \| "sequenceDiagram" \| "stateDiagram-v2" \| "erDiagram" \| "classDiagram" \| "gantt" \| "timeline" \| "unknown"` | 可识别的 Mermaid 图表类型 |
| `MermaidLayout` | `"dagre" \| "elk"` | 布局引擎类型 |
| `MermaidVisualPreset` | `"aurora-glass" \| "midnight-glass" \| "editorial" \| "print" \| (string & {})` | 内置及可扩展的视觉预设名 |
| `detectMermaidDiagramType(rawCode)` | `(rawCode: string) => MermaidDiagramType` | 提取首个非注释行推断图型（`graph` 归类为 `flowchart`） |
| `resolveMermaidLayout(rawCode, preferredLayout?)` | `(rawCode: string, preferredLayout?: MermaidLayout) => MermaidLayout` | `preferredLayout === "dagre"` 强制 Dagre，否则按 `ELK_COMPATIBLE_TYPES` 自动择优 |
| `validateMermaidSource(rawCode)` | `(rawCode: string) => MermaidValidationResult` | 静态长度/非空/危险指令 XSS 校验，返回 `{ ok, diagramType, error? }` |

*(另保留旧命名兼容别名：`AiMermaidDiagramType`、`AiMermaidLayout`、`AiMermaidRenderOptions`、`AiMermaidValidationResult`。)*

---

## 2. 渲染器与打包安全 Loader (`renderer.ts`, `loader.ts`, `loader-elk.ts`)

| 导出符号 | 子路径 / 入口 | 签名与默认值 | 说明 |
|---|---|---|---|
| `createMermaidRenderer(options?)` | 主入口 | `(options?: { loader?: MermaidEngineLoader; idPrefix?: string }) => MermaidRenderer` | `idPrefix` 默认 `"ttl-mermaid"`；创建带串行 Promise 队列的独立渲染器 |
| `setDefaultMermaidLoader(loader)` | 主入口 | `(loader: MermaidEngineLoader \| null) => void` | 替换默认全局加载器（Vite 下推荐注入 `loadMermaidWithElkEngine` 或 `loadMermaidEngine`） |
| `renderMermaidSvg(rawCode, options?)` | 主入口 | `(rawCode: string, options?: MermaidRenderOptions) => Promise<{ layoutUsed: MermaidLayout; svg: string }>` | 使用共享全局渲染器执行渲染 |
| `loadMermaidEngine` | `/loader` | `MermaidEngineLoader` | 静态字面量 `import("mermaid")` 加载器（不含 ELK） |
| `createBundledMermaidRenderer` / `renderBundledMermaidSvg` | `/loader` | 同 `createMermaidRenderer` / `renderMermaidSvg` | 绑定 `loadMermaidEngine` 的开箱打包渲染器 |
| `loadMermaidWithElkEngine` | `/loader-elk` | `MermaidEngineLoader` | 静态字面量 `import("mermaid")` + `import("@mermaid-js/layout-elk")` |
| `createBundledMermaidElkRenderer` / `renderBundledMermaidElkSvg` | `/loader-elk` | 同 `createMermaidRenderer` / `renderMermaidSvg` | 绑定 `loadMermaidWithElkEngine` 的开箱 ELK 渲染器 |

---

## 3. 主题预设与 SVG 处理 (`themes.ts`, `svg-utils.ts`)

| 导出符号 | 签名 | 说明 |
|---|---|---|
| `MERMAID_FONT_FAMILY` | `string` | 默认推荐内置字体栈常量 |
| `registerMermaidPreset(name, spec)` | `(name: string, spec: MermaidThemePresetSpec) => void` | 动态注册新主题（`darkMode`, `fontFamily?`, `themeVariables`） |
| `listMermaidPresets()` | `() => string[]` | 列出当前已注册全部主题名称 |
| `isKnownMermaidPreset(name)` / `assertKnownMermaidPreset(name)` | `(name: string) => boolean` / `string` | 校验主题预设是否已注册，未注册时抛出列出可用预设的中文错误 |
| `listMermaidPresetMetadata()` | `() => MermaidPresetMetadata[]` | 返回各预设的 `darkMode`、`defaultBackground` 与 `fontFamily` 元数据 |
| `buildMermaidConfig(preset?, layout?, overrides?)` | `(preset?, layout?, overrides?: MermaidConfigOverrides) => Record<string, unknown>` | 生成强制锁定 `securityLevel: "strict"` 的 Mermaid 初始化配置，支持安全字体/字号/变量覆写 |
| `planMermaidRenderGeometry(naturalSize, input?, limits?)` | `(naturalSize, input?, limits?) => MermaidGeometryPlan` | 按 `intrinsic` / `width` / `contain` 模式计算逻辑画布、居中偏移、超分倍率与像素边界 |
| `frameMermaidSvg(svg, geometry, options?)` | `(svg, geometry, options?: { background?: string }) => string` | 将原始 Mermaid SVG 框装为带精确尺寸、透明或实色底的严格 XML 矢量 SVG |
| `parseSvgViewBoxSize(svg)` | `(svg: string) => { width: number; height: number }` | 解析 `viewBox` 或 `width`/`height` 尺寸 |
| `normalizeSvgForXml(svg)` | `(svg: string) => string` | 修复 `<foreignObject>` `<br>` 未闭合等非严格 XML 问题 |
| `prepareScopedMermaidSvg(svg, suffix?)` | `(svg: string, suffix = "lightbox") => string` | 重写内部 ID / `url(#...)` 防同页 DOM ID 冲突（别名 `prepareLightboxMermaidSvg`） |
| `buildExpandedMermaidSvgDataUrl(svg, backgroundColor?, minPreviewWidth?)` | `(svg: string, backgroundColor = "#ffffff", minPreviewWidth = 1280) => { dataUrl, width, height }` | 构造可直接传入 LightBox 放大的安全 SVG Data URL |
| `renderMermaidPngDataUrl(svg, backgroundColor?)` | `(svg: string, backgroundColor = "#ffffff") => Promise<string \| null>` | 通过 Canvas 光栅化导出高清 PNG Data URL（环境不支持时返回 `null`） |
