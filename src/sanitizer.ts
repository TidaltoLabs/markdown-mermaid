import type { MermaidDiagramType, MermaidLayout } from "./types.js";

/** 允许的单张 Mermaid 结构图源码最大 UTF-8 字节数（与 Python 端对齐） */
export const MAX_MERMAID_SOURCE_BYTES = 32 * 1024;

/** Mermaid 错误码集合（与 Python tidaltolabs-markdown-mermaid 完全对齐） */
export type MermaidErrorCode =
  | "DIAGRAM_SCHEMA_INVALID"
  | "LIMIT_EXCEEDED"
  | "UNSAFE_DIAGRAM"
  | "DIAGRAM_SYNTAX_INVALID";

/** Mermaid 校验/规范化异常 */
export class MermaidFenceError extends Error {
  readonly code: MermaidErrorCode;
  readonly fixHint: string;

  constructor(code: MermaidErrorCode, message: string, fixHint = "") {
    super(message);
    this.name = "MermaidFenceError";
    this.code = code;
    this.fixHint = fixHint;
  }
}

/** 结构化规范化输出 */
export interface NormalizedMermaidResult {
  diagramType: Exclude<MermaidDiagramType, "unknown">;
  code: string;
  layout: MermaidLayout;
}

export const SUPPORTED_MERMAID_DIAGRAM_TYPES: readonly Exclude<MermaidDiagramType, "unknown">[] = [
  "flowchart",
  "mindmap",
  "sequenceDiagram",
  "stateDiagram-v2",
  "erDiagram",
  "classDiagram",
  "gantt",
  "timeline"
];

const SUPPORTED_SET = new Set<string>(SUPPORTED_MERMAID_DIAGRAM_TYPES);
const ELK_TYPES = new Set<string>(["flowchart", "stateDiagram-v2", "classDiagram"]);

/** 双端共享危险指令/脚本/外链检测正则（与 Python _DANGEROUS_MERMAID_RE 严格对齐） */
export const MERMAID_DANGEROUS_RE =
  /(?:%%\{\s*init\b|<\s*(?:script|iframe|object|embed)\b|\bon[a-z]+\s*=|(?<![a-z0-9_-])(?:javascript|vbscript|blob|file):|(?<![a-z0-9_-])data:(?:text\/html|image\/svg\+xml)|https?:\/\/)/is;

/** 双端共享危险 click 回调/跳转检测正则 */
export const MERMAID_UNSAFE_CLICK_RE =
  /^\s*click\s+\S+\s+(?:call|javascript:|https?:|href\b)/im;

/** YAML frontmatter 内禁止覆写 securityLevel（兼容 block 与 flow mapping 语法） */
const FRONTMATTER_UNSAFE_SECURITY_RE = /(?:^|[{,\s])["']?securityLevel["']?\s*:/im;

/** Mermaid YAML frontmatter 拆分结果 */
export interface MermaidFrontmatterSplit {
  /** 前导（含可选前置空行/注释）与闭合 `--- ... ---` 区块原样行 */
  frontmatterLines: string[];
  /** 去除 frontmatter 后的正文行 */
  bodyLines: string[];
  /** 正文在原始 `lines` 数组中的起始下标 */
  bodyStartIndex: number;
  /** 是否存在合法闭合的 YAML frontmatter */
  hasFrontmatter: boolean;
}

/**
 * 将 Mermaid 源码按行拆分为合法闭合的 YAML frontmatter 区块与正文行。
 *
 * 跳过前导空行与 `%%` 注释行后，若首行严格为 `---` 且存在配对闭合行 `---`，
 * 则保留 frontmatter 原样透传；孤立未闭合的 `---` 不跳过，交由图型识别安全拒绝。
 *
 * @param lines - 按 `\n` 切分后的源码行列表
 * @returns 拆分结果对象
 */
export function splitMermaidFrontmatter(lines: readonly string[]): MermaidFrontmatterSplit {
  let openIdx = -1;
  for (let i = 0; i < lines.length; i += 1) {
    const trimmed = lines[i]!.trim();
    if (!trimmed || trimmed.startsWith("%%")) {
      continue;
    }
    if (trimmed === "---") {
      openIdx = i;
    }
    break;
  }
  if (openIdx === -1) {
    return {
      frontmatterLines: [],
      bodyLines: [...lines],
      bodyStartIndex: 0,
      hasFrontmatter: false
    };
  }
  let closeIdx = -1;
  for (let j = openIdx + 1; j < lines.length; j += 1) {
    if (lines[j]!.trim() === "---") {
      closeIdx = j;
      break;
    }
  }
  if (closeIdx === -1) {
    return {
      frontmatterLines: [],
      bodyLines: [...lines],
      bodyStartIndex: 0,
      hasFrontmatter: false
    };
  }
  return {
    frontmatterLines: lines.slice(0, closeIdx + 1),
    bodyLines: lines.slice(closeIdx + 1),
    bodyStartIndex: closeIdx + 1,
    hasFrontmatter: true
  };
}

/**
 * 检查闭合 YAML frontmatter 区块内是否包含禁止覆写的安全配置项（如 `securityLevel`）。
 */
export function hasUnsafeFrontmatterConfig(frontmatterLines: readonly string[]): boolean {
  return frontmatterLines.some((line) => FRONTMATTER_UNSAFE_SECURITY_RE.test(line));
}

const CONTROL_CHARS_RE = /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g;
const BR_TAG_RE = /<br\s*\/?>/gi;
const FENCE_WRAPPER_RE = /^\s*`{3,}(?:mermaid)?\s*\n(.*?)\n`{3,}\s*$/is;
const NEEDS_QUOTES_RE = /[^\x00-\x7f]|[\s()（）[\]{}:;/\\,?!@#%^&*+=<>|~`]/;
const NODE_ID_START_RE = /[A-Za-z0-9_.-]/;
const DIRECTIVE_LINE_RE =
  /^\s*(?:%%|style\b|classDef\b|class\b|linkStyle\b|click\b|direction\b|end\s*$)/i;
const SUBGRAPH_RE = /^(\s*subgraph\s+)(.+?)\s*$/i;

const SHAPE_DELIMS: readonly [string, string][] = [
  ["([", "])"],
  ["[(", ")]"],
  ["[[", "]]"],
  ["((", "))"],
  ["{{", "}}"],
  ["[/", "/]"],
  ["[\\", "\\]"],
  ["[/", "\\]"],
  ["[\\", "/]"],
  ["[", "]"],
  ["(", ")"],
  ["{", "}"]
];

function stripOuterFence(rawCode: string): string {
  let text = String(rawCode ?? "").replaceAll("\r\n", "\n").replaceAll("\r", "\n").trim();
  const m = FENCE_WRAPPER_RE.exec(text);
  if (m && m[1] !== undefined) {
    text = m[1].trim();
  }
  return text;
}

function detectHeaderDiagramType(bodyLines: readonly string[]): Exclude<MermaidDiagramType, "unknown"> | null {
  for (const line of bodyLines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("%%")) continue;
    const low = trimmed.toLowerCase();
    if (low.startsWith("flowchart") || /^graph(?:\s|$)/.test(low)) return "flowchart";
    if (low === "mindmap" || low.startsWith("mindmap ")) return "mindmap";
    if (low === "sequencediagram") return "sequenceDiagram";
    if (low === "statediagram" || low === "statediagram-v2") return "stateDiagram-v2";
    if (low === "erdiagram") return "erDiagram";
    if (low === "classdiagram") return "classDiagram";
    if (low === "gantt") return "gantt";
    if (low === "timeline") return "timeline";
    return null;
  }
  return null;
}

function matchBalancedDelimiter(line: string, openPos: number, openTok: string, closeTok: string): number | null {
  let i = openPos + openTok.length;
  const n = line.length;
  let inQuotes = false;

  if (openTok === "(" || openTok === "[" || openTok === "{") {
    const closeCh = closeTok;
    let depth = 1;
    while (i < n) {
      const ch = line[i];
      if (ch === '"') {
        inQuotes = !inQuotes;
      } else if (!inQuotes) {
        if (ch === openTok) depth += 1;
        else if (ch === closeCh) {
          depth -= 1;
          if (depth === 0) return i;
        }
      }
      i += 1;
    }
    return null;
  }

  while (i < n) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
      i += 1;
      continue;
    }
    if (!inQuotes && line.startsWith(closeTok, i)) {
      return i;
    }
    i += 1;
  }
  return null;
}

function quoteLabelIfNeeded(inner: string): string {
  const stripped = inner.trim();
  if (!stripped) return inner;
  if (stripped.length >= 2 && stripped.startsWith('"') && stripped.endsWith('"')) {
    return stripped;
  }
  if (NEEDS_QUOTES_RE.test(stripped)) {
    return `"${stripped.replaceAll('"', "'")}"`;
  }
  return stripped;
}

function protectFlowchartLine(line: string, sgCounter: { count: number }): string {
  if (DIRECTIVE_LINE_RE.test(line)) return line;

  const sgMatch = SUBGRAPH_RE.exec(line);
  if (sgMatch) {
    const prefix = sgMatch[1] ?? "";
    const rest = (sgMatch[2] ?? "").trim();
    if (rest.includes("[") && rest.includes("]")) {
      // 保留显式 ID[title] 并继续进入节点保护
    } else if (rest.startsWith('"') && rest.endsWith('"')) {
      return line;
    } else {
      sgCounter.count += 1;
      if (NEEDS_QUOTES_RE.test(rest)) {
        return `${prefix}sg_${sgCounter.count}["${rest.replaceAll('"', "'")}"]`;
      }
      return line;
    }
  }

  const out: string[] = [];
  let i = 0;
  const n = line.length;
  while (i < n) {
    const ch = line[i] ?? "";
    if (ch === '"') {
      const endQ = line.indexOf('"', i + 1);
      if (endQ === -1) {
        out.push(line.slice(i));
        break;
      }
      out.push(line.slice(i, endQ + 1));
      i = endQ + 1;
      continue;
    }
    if (ch === "|") {
      const endP = line.indexOf("|", i + 1);
      if (endP !== -1) {
        out.push(`|${quoteLabelIfNeeded(line.slice(i + 1, endP))}|`);
        i = endP + 1;
        continue;
      }
    }

    const lastOut = out.length > 0 ? out[out.length - 1] : "";
    const lastCh = lastOut ? lastOut[lastOut.length - 1] ?? "" : "";
    const prevIsId = Boolean(lastCh) && NODE_ID_START_RE.test(lastCh);

    let matchedDelim: readonly [string, string] | null = null;
    if (prevIsId && (ch === "(" || ch === "[" || ch === "{")) {
      for (const pair of SHAPE_DELIMS) {
        if (line.startsWith(pair[0], i)) {
          matchedDelim = pair;
          break;
        }
      }
    }

    if (matchedDelim !== null) {
      const [op, cl] = matchedDelim;
      const closePos = matchBalancedDelimiter(line, i, op, cl);
      if (closePos !== null) {
        const inner = line.slice(i + op.length, closePos);
        out.push(`${op}${quoteLabelIfNeeded(inner)}${cl}`);
        i = closePos + cl.length;
        continue;
      }
    }

    out.push(ch);
    i += 1;
  }

  return out.join("");
}

function protectMindmapLines(lines: string[]): string[] {
  const protectedLines: string[] = [];
  let headerSeen = false;
  let rootCount = 0;
  let rootIndent: number | null = null;

  for (const line of lines) {
    const expanded = line.replaceAll("\t", "  ");
    const trimmed = expanded.trim();
    if (!trimmed || trimmed.startsWith("%%")) {
      protectedLines.push(expanded);
      continue;
    }
    if (/^::icon\(\s*\)\s*$/i.test(trimmed)) {
      continue;
    }
    if (!headerSeen && trimmed.toLowerCase().startsWith("mindmap")) {
      headerSeen = true;
      protectedLines.push("mindmap");
      continue;
    }

    const indent = expanded.length - expanded.trimStart().length;
    if (rootIndent === null) rootIndent = indent;
    if (indent <= rootIndent) {
      rootCount += 1;
      if (rootCount > 1) {
        throw new MermaidFenceError(
          "DIAGRAM_SYNTAX_INVALID",
          "mindmap 仅允许包含一个顶层根节点。"
        );
      }
    }

    const mShapePrefix = /^([ \t]*)([A-Za-z0-9_.-]+)/.exec(expanded);
    if (mShapePrefix) {
      const lead = mShapePrefix[1] ?? "";
      const nid = mShapePrefix[2] ?? "";
      const restPos = mShapePrefix[0].length;
      const trimmedEnd = expanded.trimEnd();
      let matched = false;
      for (const [op, cl] of SHAPE_DELIMS) {
        if (
          trimmedEnd.startsWith(op, restPos) &&
          trimmedEnd.endsWith(cl) &&
          trimmedEnd.length > restPos + op.length + cl.length
        ) {
          const body = trimmedEnd.slice(restPos + op.length, trimmedEnd.length - cl.length);
          protectedLines.push(`${lead}${nid}${op}${quoteLabelIfNeeded(body)}${cl}`);
          matched = true;
          break;
        }
      }
      if (matched) continue;
    }

    if (trimmed.startsWith("::") || trimmed.startsWith("root")) {
      protectedLines.push(expanded);
      continue;
    }
    if (trimmed.startsWith("(") || trimmed.startsWith("[") || trimmed.startsWith("{") || trimmed.startsWith('"')) {
      protectedLines.push(expanded);
      continue;
    }
    if (/[()[\]{}:]/.test(trimmed)) {
      protectedLines.push(`${" ".repeat(indent)}"${trimmed.replaceAll('"', "'")}"`);
      continue;
    }
    protectedLines.push(expanded);
  }

  if (rootCount === 0) {
    throw new MermaidFenceError("DIAGRAM_SYNTAX_INVALID", "mindmap 缺少顶层根节点。");
  }
  return protectedLines;
}

/**
 * 清洗、安全校验、语法保护 Mermaid 源码并返回规范化结果（与 Python `normalize_mermaid_code` 契约严格对齐）。
 *
 * @param rawCode - 原始 Mermaid 源码（允许外层 Markdown 围栏包裹）
 * @param options - 可选期望图型、字节上限与布局偏好
 * @returns 规范化后的图型、源码与默认推荐布局
 */
export function normalizeMermaidCode(
  rawCode: string,
  options?: {
    diagramType?: string | undefined;
    maxSourceBytes?: number | undefined;
    preferredLayout?: MermaidLayout | undefined;
  }
): NormalizedMermaidResult {
  const expectedType = options?.diagramType?.trim() || undefined;
  if (expectedType !== undefined && !SUPPORTED_SET.has(expectedType)) {
    throw new MermaidFenceError(
      "DIAGRAM_SCHEMA_INVALID",
      `不支持的 Mermaid 图型声明: ${expectedType}`
    );
  }

  const maxBytes = options?.maxSourceBytes ?? MAX_MERMAID_SOURCE_BYTES;
  let cleaned = stripOuterFence(rawCode).replace(CONTROL_CHARS_RE, "");
  cleaned = cleaned.replace(BR_TAG_RE, "\\n");
  if (!cleaned) {
    throw new MermaidFenceError("DIAGRAM_SCHEMA_INVALID", "结构图源码为空。");
  }

  const byteLen = new TextEncoder().encode(cleaned).length;
  if (byteLen > maxBytes) {
    throw new MermaidFenceError(
      "LIMIT_EXCEEDED",
      `结构图源码大小超过 ${maxBytes} 字节上限。`
    );
  }

  if (MERMAID_DANGEROUS_RE.test(cleaned) || MERMAID_UNSAFE_CLICK_RE.test(cleaned)) {
    throw new MermaidFenceError(
      "UNSAFE_DIAGRAM",
      "结构图配置包含受限指令、外链协议或危险脚本声明。"
    );
  }

  const rawLines = cleaned.split("\n");
  const { frontmatterLines, bodyLines: rawBodyLines, hasFrontmatter } = splitMermaidFrontmatter(rawLines);
  if (hasFrontmatter && hasUnsafeFrontmatterConfig(frontmatterLines)) {
    throw new MermaidFenceError(
      "UNSAFE_DIAGRAM",
      "结构图配置包含受限指令、外链协议或危险脚本声明。"
    );
  }

  let bodyLines = rawBodyLines.map((ln) => ln.replaceAll("\t", "  "));
  const detected = detectHeaderDiagramType(bodyLines);
  if (detected === null) {
    throw new MermaidFenceError(
      "DIAGRAM_SYNTAX_INVALID",
      "未识别的结构图类型声明。"
    );
  }
  if (expectedType && expectedType !== detected) {
    throw new MermaidFenceError(
      "DIAGRAM_SCHEMA_INVALID",
      `声明图型 ${expectedType} 与实际图型 ${detected} 不匹配。`
    );
  }

  const nonEmptyLines = bodyLines
    .map((ln) => ln.trim())
    .filter((ln) => ln.length > 0 && !ln.startsWith("%%"));
  if (nonEmptyLines.length < 2) {
    throw new MermaidFenceError("DIAGRAM_SYNTAX_INVALID", "结构图内容过少，至少需要图型头与一条语句。");
  }

  if (detected === "flowchart") {
    let sgOpen = 0;
    let sgClose = 0;
    for (const ln of nonEmptyLines.slice(1)) {
      if (/^subgraph(?:\s|$)/i.test(ln)) sgOpen += 1;
      else if (/^end\s*$/i.test(ln)) sgClose += 1;
    }
    if (sgOpen !== sgClose) {
      throw new MermaidFenceError(
        "DIAGRAM_SYNTAX_INVALID",
        `flowchart 的 subgraph(${sgOpen}) 与 end(${sgClose}) 未成对闭合。`
      );
    }
    const sgCounter = { count: 0 };
    bodyLines = bodyLines.map((ln) => protectFlowchartLine(ln, sgCounter));
  } else if (detected === "mindmap") {
    bodyLines = protectMindmapLines(bodyLines);
  }

  const normalizedCode = [...frontmatterLines, ...bodyLines].join("\n").trim();
  const layout: MermaidLayout =
    options?.preferredLayout === "dagre"
      ? "dagre"
      : ELK_TYPES.has(detected)
        ? "elk"
        : "dagre";

  return {
    diagramType: detected,
    code: normalizedCode,
    layout
  };
}
