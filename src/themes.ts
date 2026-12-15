import type {
  MermaidConfigOverrides,
  MermaidLayout,
  MermaidPresetMetadata,
  MermaidThemePresetSpec,
  MermaidVisualPreset
} from "./types.js";
import { MAX_MERMAID_SOURCE_CHARS } from "./validator.js";

const UNSAFE_THEME_VALUE_PATTERN = /<\/|javascript:|expression\s*\(|url\s*\(|[\u0000-\u001f]/iu;

/** 默认跨平台中文无衬线字体栈 */
export const MERMAID_FONT_FAMILY =
  "'PingFang SC', 'Microsoft YaHei', 'Helvetica Neue', system-ui, -apple-system, sans-serif";

const PRESET_REGISTRY = new Map<string, MermaidThemePresetSpec>([
  [
    "midnight-glass",
    {
      darkMode: true,
      themeVariables: {
        background: "transparent",
        clusterBkg: "#0f172a",
        clusterBorder: "#334155",
        edgeLabelBackground: "#0f172a",
        fontSize: "13px",
        lineColor: "#94a3b8",
        mainBkg: "#1e293b",
        nodeBorder: "#38bdf8",
        primaryBorderColor: "#38bdf8",
        primaryColor: "#1e293b",
        primaryTextColor: "#f1f5f9",
        secondaryBorderColor: "#818cf8",
        secondaryColor: "#0f172a",
        secondaryTextColor: "#e2e8f0",
        tertiaryBorderColor: "#60a5fa",
        tertiaryColor: "#172554",
        tertiaryTextColor: "#e0f2fe",
        textColor: "#f1f5f9",
        titleColor: "#f8fafc"
      }
    }
  ],
  [
    "editorial",
    {
      darkMode: false,
      themeVariables: {
        background: "transparent",
        clusterBkg: "#f8fafc",
        clusterBorder: "#cbd5e1",
        edgeLabelBackground: "#ffffff",
        fontSize: "13px",
        lineColor: "#475569",
        mainBkg: "#ffffff",
        nodeBorder: "#475569",
        primaryBorderColor: "#475569",
        primaryColor: "#ffffff",
        primaryTextColor: "#0f172a",
        secondaryBorderColor: "#64748b",
        secondaryColor: "#f8fafc",
        secondaryTextColor: "#0f172a",
        tertiaryBorderColor: "#94a3b8",
        tertiaryColor: "#f1f5f9",
        tertiaryTextColor: "#334155",
        textColor: "#0f172a",
        titleColor: "#0f172a"
      }
    }
  ],
  [
    "print",
    {
      darkMode: false,
      themeVariables: {
        background: "#ffffff",
        clusterBkg: "#f8fafc",
        clusterBorder: "#94a3b8",
        edgeLabelBackground: "#ffffff",
        fontSize: "13px",
        lineColor: "#334155",
        mainBkg: "#ffffff",
        nodeBorder: "#1e293b",
        primaryBorderColor: "#1e293b",
        primaryColor: "#ffffff",
        primaryTextColor: "#0f172a",
        secondaryBorderColor: "#475569",
        secondaryColor: "#f8fafc",
        secondaryTextColor: "#0f172a",
        tertiaryBorderColor: "#64748b",
        tertiaryColor: "#f1f5f9",
        tertiaryTextColor: "#1e293b",
        textColor: "#0f172a",
        titleColor: "#0f172a"
      }
    }
  ],
  [
    "aurora-glass",
    {
      darkMode: false,
      themeVariables: {
        background: "transparent",
        clusterBkg: "#f8fafc",
        clusterBorder: "#cbd5e1",
        edgeLabelBackground: "#ffffff",
        fontSize: "13px",
        lineColor: "#64748b",
        mainBkg: "#eff6ff",
        nodeBorder: "#3b82f6",
        primaryBorderColor: "#3b82f6",
        primaryColor: "#eff6ff",
        primaryTextColor: "#1e293b",
        secondaryBorderColor: "#38bdf8",
        secondaryColor: "#f0f9ff",
        secondaryTextColor: "#0f172a",
        tertiaryBorderColor: "#94a3b8",
        tertiaryColor: "#f8fafc",
        tertiaryTextColor: "#334155",
        textColor: "#1e293b",
        titleColor: "#0f172a"
      }
    }
  ]
]);

/**
 * 注册或覆盖自定义 Mermaid 主题预设。
 *
 * @param name - 主题预设名称
 * @param spec - 主题明暗模式与 CSS 变量配置
 */
export function registerMermaidPreset(name: string, spec: MermaidThemePresetSpec): void {
  const cleanName = name.trim();
  if (!cleanName) {
    throw new Error("Mermaid 主题预设名称不能为空");
  }
  PRESET_REGISTRY.set(cleanName, {
    darkMode: spec.darkMode,
    fontFamily: spec.fontFamily,
    themeVariables: { ...spec.themeVariables }
  });
}

/**
 * 列出当前已注册的所有 Mermaid 主题预设名称。
 */
export function listMermaidPresets(): string[] {
  return Array.from(PRESET_REGISTRY.keys());
}

/**
 * 判断指定预设名称是否已注册。
 */
export function isKnownMermaidPreset(name: string): boolean {
  return PRESET_REGISTRY.has(name.trim());
}

/**
 * 严格校验 Mermaid 预设名称已注册，未注册时抛出清晰中文错误并列出可用预设。
 */
export function assertKnownMermaidPreset(name: string): string {
  const clean = name.trim();
  if (!clean || !PRESET_REGISTRY.has(clean)) {
    throw new Error(
      `未知 Mermaid 主题预设：${name || "(空)"}。可用预设：${listMermaidPresets().join("、")}`
    );
  }
  return clean;
}

/**
 * 列出全部已注册预设的明暗基调、默认导出的画布底色及推荐字体栈元数据。
 */
export function listMermaidPresetMetadata(): MermaidPresetMetadata[] {
  return Array.from(PRESET_REGISTRY.entries()).map(([name, spec]) => {
    const bgVar = spec.themeVariables.background;
    const defaultBackground =
      bgVar && bgVar !== "transparent"
        ? bgVar
        : spec.darkMode
          ? "#0f172a"
          : "#ffffff";
    return {
      name,
      darkMode: spec.darkMode,
      defaultBackground,
      fontFamily: spec.fontFamily || MERMAID_FONT_FAMILY
    };
  });
}

function sanitizeSafeThemeValue(value: string | undefined, fallback: string): string {
  if (!value) return fallback;
  const trimmed = value.trim();
  if (!trimmed || UNSAFE_THEME_VALUE_PATTERN.test(trimmed)) {
    throw new Error("Mermaid 主题参数包含不安全字符或指令");
  }
  return trimmed;
}

function sanitizeThemeVariables(
  vars: Record<string, string> | undefined
): Record<string, string> {
  if (!vars) return {};
  const cleaned: Record<string, string> = {};
  for (const [key, value] of Object.entries(vars)) {
    if (!/^[a-zA-Z0-9_-]{1,64}$/.test(key)) {
      throw new Error(`Mermaid 主题变量键名非法：${key}`);
    }
    cleaned[key] = sanitizeSafeThemeValue(value, "");
  }
  return cleaned;
}

/**
 * 生成锁定严密安全沙箱键的 `mermaid.initialize` 配置对象。
 *
 * @param preset - 视觉主题预设名称（默认 `aurora-glass`）
 * @param layout - 布局引擎（`elk` 或 `dagre`）
 * @param overrides - 可选字体栈、字号、htmlLabels 与安全过滤后的主题变量覆写
 * @returns 可安全传入 `mermaid.initialize()` 的完整配置对象
 */
export function buildMermaidConfig(
  preset: MermaidVisualPreset = "aurora-glass",
  layout: MermaidLayout = "elk",
  overrides: MermaidConfigOverrides = {}
): Record<string, unknown> {
  const spec = PRESET_REGISTRY.get(preset) ?? PRESET_REGISTRY.get("aurora-glass")!;
  const baseFontFamily = spec.fontFamily || MERMAID_FONT_FAMILY;
  const fontFamily = sanitizeSafeThemeValue(overrides.fontFamily, baseFontFamily);
  const safeExtraVars = sanitizeThemeVariables(overrides.themeVariables);
  const safeFontSize = overrides.fontSize
    ? sanitizeSafeThemeValue(overrides.fontSize, "13px")
    : undefined;

  return {
    darkMode: spec.darkMode,
    elk: {
      mergeEdges: true,
      nodePlacementStrategy: "SIMPLE"
    },
    flowchart: {
      curve: "basis",
      htmlLabels: Boolean(overrides.htmlLabels ?? false),
      nodeSpacing: 46,
      rankSpacing: 56,
      wrappingWidth: 260
    },
    fontFamily,
    layout,
    maxEdges: 500,
    maxTextSize: MAX_MERMAID_SOURCE_CHARS,
    secure: [
      "secure",
      "securityLevel",
      "startOnLoad",
      "maxTextSize",
      "maxEdges",
      "suppressErrorRendering",
      "themeCSS"
    ],
    securityLevel: "strict",
    startOnLoad: false,
    suppressErrorRendering: true,
    theme: "base",
    themeVariables: {
      fontFamily,
      ...spec.themeVariables,
      ...safeExtraVars,
      ...(safeFontSize ? { fontSize: safeFontSize } : {})
    }
  };
}
