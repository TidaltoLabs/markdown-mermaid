/** 支持识别的 Mermaid 结构图类型 */
export type MermaidDiagramType =
  | "classDiagram"
  | "erDiagram"
  | "flowchart"
  | "gantt"
  | "mindmap"
  | "sequenceDiagram"
  | "stateDiagram-v2"
  | "timeline"
  | "unknown";

/** 支持的 Mermaid 布局引擎 */
export type MermaidLayout = "dagre" | "elk";

/** 内置与扩展可视化主题预设名称 */
export type MermaidVisualPreset =
  | "aurora-glass"
  | "midnight-glass"
  | "editorial"
  | "print"
  | (string & {});

/** 渲染引擎需要实现的最小 Mermaid 接口契约（便于动态加载与测试注入） */
export interface MermaidEngineLike {
  initialize: (config: Record<string, unknown>) => void;
  render: (id: string, code: string) => Promise<{ svg: string }>;
  registerLayoutLoaders?: (loaders: unknown) => void;
}

/** 延迟加载 Mermaid 核心库及可选 ELK 布局器的函数签名 */
export type MermaidEngineLoader = () => Promise<{
  mermaid: MermaidEngineLike;
  elkLayouts?: unknown | null;
}>;

/** Mermaid 单次渲染配置选项 */
export interface MermaidRenderOptions {
  /** 优先使用的布局引擎（默认流程/状态/类图优先使用 elk） */
  layout?: MermaidLayout;
  /** 视觉主题预设（内置 aurora-glass / midnight-glass / editorial / print） */
  preset?: MermaidVisualPreset;
}

/** Mermaid 静态安全校验结果 */
export interface MermaidValidationResult {
  /** 识别到的结构图类型 */
  diagramType: MermaidDiagramType;
  /** 校验失败时的中文错误提示 */
  error?: string;
  /** 是否通过安全与语法基础校验 */
  ok: boolean;
}

/** Mermaid 主题配色配置结构 */
export interface MermaidThemePresetSpec {
  /** 是否为深色主题 */
  darkMode: boolean;
  /** 可选额外字体覆盖 */
  fontFamily?: string;
  /** 透传给 mermaid.initialize 的 themeVariables 映射 */
  themeVariables: Record<string, string>;
}

/** 向后兼容中台旧命名别名 */
export type AiMermaidDiagramType = MermaidDiagramType;
export type AiMermaidLayout = MermaidLayout;
export type AiMermaidRenderOptions = MermaidRenderOptions;
export type AiMermaidValidationResult = MermaidValidationResult;
