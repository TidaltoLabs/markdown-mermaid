import type { MermaidDiagramType, MermaidLayout, MermaidValidationResult } from "./types.js";
import {
  hasUnsafeFrontmatterConfig,
  MERMAID_DANGEROUS_RE,
  MERMAID_UNSAFE_CLICK_RE,
  splitMermaidFrontmatter
} from "./sanitizer.js";

/** 允许的单张 Mermaid 结构图源码最大字符数 */
export const MAX_MERMAID_SOURCE_CHARS = 50_000;

/** 适合优先启用 ELK 分层正交布局的图型集合 */
export const ELK_COMPATIBLE_TYPES: ReadonlySet<MermaidDiagramType> = new Set<MermaidDiagramType>([
  "classDiagram",
  "flowchart",
  "stateDiagram-v2"
]);

/**
 * 根据源码首个非空且非注释行识别 Mermaid 图型。
 *
 * @param rawCode - Mermaid 原始源码
 * @returns 识别到的图型，未识别时返回 `"unknown"`
 */
export function detectMermaidDiagramType(rawCode: string): MermaidDiagramType {
  const lines = String(rawCode ?? "").replaceAll("\r\n", "\n").replaceAll("\r", "\n").split("\n");
  const { bodyLines } = splitMermaidFrontmatter(lines);
  for (const rawLine of bodyLines) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith("%%")) {
      continue;
    }
    const low = trimmed.toLowerCase();
    if (low.startsWith("flowchart") || /^graph(?:\s|$)/.test(low)) return "flowchart";
    if (low.startsWith("mindmap")) return "mindmap";
    if (low.startsWith("sequencediagram")) return "sequenceDiagram";
    if (low.startsWith("statediagram")) return "stateDiagram-v2";
    if (low.startsWith("erdiagram")) return "erDiagram";
    if (low.startsWith("classdiagram")) return "classDiagram";
    if (low.startsWith("gantt")) return "gantt";
    if (low.startsWith("timeline")) return "timeline";
    break;
  }
  return "unknown";
}

/**
 * 结合图型决定默认布局引擎（流程/状态/类图优先采用 ELK，其余图型自动回退原生布局）。
 *
 * @param rawCode - Mermaid 原始源码
 * @param preferredLayout - 调用方期望的布局引擎
 * @returns 实际选用的布局引擎
 */
export function resolveMermaidLayout(
  rawCode: string,
  preferredLayout?: MermaidLayout
): MermaidLayout {
  const dtype = detectMermaidDiagramType(rawCode);
  if (preferredLayout === "dagre") {
    return "dagre";
  }
  return ELK_COMPATIBLE_TYPES.has(dtype) ? "elk" : "dagre";
}

/**
 * 对 Mermaid 源码执行静态安全策略检查，拦截沙箱逃逸指令与危险脚本。
 *
 * @param rawCode - Mermaid 原始源码
 * @returns 校验结果对象
 */
export function validateMermaidSource(rawCode: string): MermaidValidationResult {
  const code = (rawCode ?? "").trim();
  if (!code) {
    return { diagramType: "unknown", error: "结构图源码为空", ok: false };
  }
  if (code.length > MAX_MERMAID_SOURCE_CHARS) {
    return {
      diagramType: "unknown",
      error: `结构图源码长度超过 ${MAX_MERMAID_SOURCE_CHARS} 字符上限`,
      ok: false
    };
  }
  const { frontmatterLines, hasFrontmatter } = splitMermaidFrontmatter(
    code.replaceAll("\r\n", "\n").replaceAll("\r", "\n").split("\n")
  );
  if (
    MERMAID_DANGEROUS_RE.test(code) ||
    MERMAID_UNSAFE_CLICK_RE.test(code) ||
    (hasFrontmatter && hasUnsafeFrontmatterConfig(frontmatterLines))
  ) {
    return {
      diagramType: "unknown",
      error: "结构图配置包含受限指令、外链协议或危险脚本声明",
      ok: false
    };
  }
  const diagramType = detectMermaidDiagramType(code);
  if (diagramType === "unknown") {
    return {
      diagramType,
      error: "未识别的结构图类型声明",
      ok: false
    };
  }
  return { diagramType, ok: true };
}
