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

/** Mermaid 尺寸适配模式 */
export type MermaidFitMode = "intrinsic" | "width" | "contain";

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

/** 延迟加载器接收的可选布局上下文（用于按图型条件懒加载 ELK 引擎） */
export interface MermaidEngineLoaderContext {
  layout?: MermaidLayout;
}

/** 延迟加载 Mermaid 核心库及可选 ELK 布局器的函数签名（兼容无参实现） */
export type MermaidEngineLoader = (ctx?: MermaidEngineLoaderContext) => Promise<{
  mermaid: MermaidEngineLike;
  elkLayouts?: unknown | null;
}>;

/** Mermaid 安全配置覆写选项 */
export interface MermaidConfigOverrides {
  /** 可选自定义字体栈 */
  fontFamily?: string | undefined;
  /** 可选自定义基准字号（如 "14px"） */
  fontSize?: string | undefined;
  /** 可选是否启用 htmlLabels（默认 false） */
  htmlLabels?: boolean | undefined;
  /** 可选额外主题变量覆写（经安全字符过滤） */
  themeVariables?: Record<string, string> | undefined;
}

/** Mermaid 单次渲染配置选项 */
export interface MermaidRenderOptions {
  /** 优先使用的布局引擎（默认流程/状态/类图优先使用 elk） */
  layout?: MermaidLayout | undefined;
  /** 视觉主题预设（内置 aurora-glass / midnight-glass / editorial / print） */
  preset?: MermaidVisualPreset | undefined;
  /** 为 true 时严格校验 preset 必须已注册 */
  strictPreset?: boolean | undefined;
  /** 可选字体栈覆写 */
  fontFamily?: string | undefined;
  /** 可选基准字号覆写 */
  fontSize?: string | undefined;
  /** 可选主题变量覆写 */
  themeVariables?: Record<string, string> | undefined;
}

/** Mermaid 主题预设摘要元数据 */
export interface MermaidPresetMetadata {
  name: string;
  darkMode: boolean;
  defaultBackground: string;
  fontFamily: string;
}

/** Mermaid 几何与超分规划输入参数 */
export interface MermaidGeometryInput {
  /** 目标逻辑画布宽度（CSS px） */
  width?: number | undefined;
  /** 目标逻辑画布高度（CSS px） */
  height?: number | undefined;
  /** 目标物理输出宽度（px） */
  outputWidth?: number | undefined;
  /** 目标物理输出高度（px） */
  outputHeight?: number | undefined;
  /** 超分辨率倍率（默认 2，范围 1~4） */
  scale?: number | undefined;
  /** 四周留白（CSS px，默认 16，范围 0~512） */
  padding?: number | undefined;
  /** 尺寸适配模式（默认由是否传宽高自动推断，否则 "intrinsic"） */
  fit?: MermaidFitMode | undefined;
  /** intrinsic 模式下目标最小内容宽度（默认 960） */
  minWidth?: number | undefined;
}

/** Mermaid 物理输出安全上限 */
export interface MermaidGeometryLimits {
  maxEdgePx?: number | undefined;
  maxTotalPixels?: number | undefined;
  minScale?: number | undefined;
  maxScale?: number | undefined;
}

/** Mermaid 几何与超分规划输出 */
export interface MermaidGeometryPlan {
  fit: MermaidFitMode;
  naturalWidth: number;
  naturalHeight: number;
  contentWidth: number;
  contentHeight: number;
  offsetX: number;
  offsetY: number;
  padding: number;
  canvasWidth: number;
  canvasHeight: number;
  scale: number;
  outputWidth: number;
  outputHeight: number;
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
