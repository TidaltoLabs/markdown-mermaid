import { describe, expect, it } from "vitest";
import {
  detectMermaidDiagramType,
  MAX_MERMAID_SOURCE_BYTES,
  MermaidFenceError,
  normalizeMermaidCode,
  resolveMermaidLayout,
  splitMermaidFrontmatter,
  validateMermaidSource
} from "../src/index.js";

describe("markdown-mermaid L0 统一规范化与双端契约", () => {
  it("应剥离外层围栏、转换 <br> 并为中文与特殊符号节点自动补全英文双引号", () => {
    const raw = [
      "```mermaid",
      "flowchart TD",
      "  subgraph 核心流程（第一期）",
      "    A[用户发起/请求<br/>校验] -->|条件(重要)| B([返回结果: 成功])",
      "  end",
      "```"
    ].join("\n");

    const res = normalizeMermaidCode(raw);
    expect(res.diagramType).toBe("flowchart");
    expect(res.layout).toBe("elk");
    expect(res.code).toContain('subgraph sg_1["核心流程（第一期）"]');
    expect(res.code).toContain('A["用户发起/请求\\n校验"]');
    expect(res.code).toContain('|"条件(重要)"|');
    expect(res.code).toContain('B(["返回结果: 成功"])');
  });

  it("应支持 mindmap 自动引用保护并拒绝多根节点或缺失根节点", () => {
    const ok = normalizeMermaidCode("mindmap\n  root((系统总览))\n    节点: A/B\n");
    expect(ok.diagramType).toBe("mindmap");
    expect(ok.layout).toBe("dagre");
    expect(ok.code).toContain('"节点: A/B"');

    expect(() => normalizeMermaidCode("mindmap\n  root1\n  root2")).toThrowError(MermaidFenceError);
    expect(() => normalizeMermaidCode("mindmap\n  %% only comment")).toThrowError(MermaidFenceError);
  });

  it("应严格拦截空内容、超字节、危险指令、外链协议及未闭合 subgraph", () => {
    expect(() => normalizeMermaidCode("   ")).toThrowError(
      expect.objectContaining({ code: "DIAGRAM_SCHEMA_INVALID" })
    );
    expect(() =>
      normalizeMermaidCode(`flowchart TD\nA[${"x".repeat(MAX_MERMAID_SOURCE_BYTES + 10)}]`)
    ).toThrowError(expect.objectContaining({ code: "LIMIT_EXCEEDED" }));

    for (const bad of [
      '%%{init: {"theme": "base"}}%%\nflowchart TD\nA-->B',
      "flowchart TD\nA-->B\nclick A href \"https://evil.example\"",
      "flowchart TD\nA[https://evil.example]-->B",
      "flowchart TD\nA[<script>alert(1)</script>]-->B",
      "flowchart TD\nA[javascript:alert(1)]-->B"
    ]) {
      expect(() => normalizeMermaidCode(bad)).toThrowError(
        expect.objectContaining({ code: "UNSAFE_DIAGRAM" })
      );
    }

    expect(() =>
      normalizeMermaidCode("flowchart TD\nsubgraph g1\nA-->B")
    ).toThrowError(expect.objectContaining({ code: "DIAGRAM_SYNTAX_INVALID" }));

    expect(() =>
      normalizeMermaidCode("sequenceDiagram\nA->>B: ok", { diagramType: "flowchart" })
    ).toThrowError(expect.objectContaining({ code: "DIAGRAM_SCHEMA_INVALID" }));
  });

  it("支持保留官方 YAML frontmatter 并同步完成图型识别、安全校验与布局推断", () => {
    const elkFlowchart = [
      "---",
      "config:",
      "  layout: elk",
      "---",
      "flowchart LR",
      "  A[输入] --> B[输出]"
    ].join("\n");

    expect(detectMermaidDiagramType(elkFlowchart)).toBe("flowchart");
    expect(resolveMermaidLayout(elkFlowchart, "elk")).toBe("elk");
    expect(validateMermaidSource(elkFlowchart)).toEqual({ diagramType: "flowchart", ok: true });

    const normFlow = normalizeMermaidCode(elkFlowchart);
    expect(normFlow.diagramType).toBe("flowchart");
    expect(normFlow.layout).toBe("elk");
    expect(normFlow.code).toContain("---\nconfig:\n  layout: elk\n---\nflowchart LR");
    expect(normFlow.code).toContain('A["输入"] --> B["输出"]');

    const seqNeutral = [
      "---",
      "config:",
      "  theme: neutral",
      "---",
      "sequenceDiagram",
      "  U->>S: 请求",
      "  S-->>U: 返回"
    ].join("\n");
    expect(detectMermaidDiagramType(seqNeutral)).toBe("sequenceDiagram");
    expect(resolveMermaidLayout(seqNeutral, "elk")).toBe("dagre");
    expect(validateMermaidSource(seqNeutral)).toEqual({ diagramType: "sequenceDiagram", ok: true });
    expect(normalizeMermaidCode(seqNeutral).code).toContain("theme: neutral");

    // 带前导注释与 frontmatter 的 mindmap
    const mm = [
      "%% 导图说明",
      "---",
      "config:",
      "  theme: base",
      "---",
      "mindmap",
      "  root((总览))",
      "    子节点: A/B"
    ].join("\n");
    expect(normalizeMermaidCode(mm).code).toContain("%% 导图说明\n---\nconfig:");
    expect(normalizeMermaidCode(mm).code).toContain('"子节点: A/B"');

    // 孤立未闭合 --- 须安全拒绝
    const unclosed = "---\nconfig:\n  layout: elk\nflowchart LR\n  A --> B";
    expect(splitMermaidFrontmatter(unclosed.split("\n")).hasFrontmatter).toBe(false);
    expect(detectMermaidDiagramType(unclosed)).toBe("unknown");
    expect(validateMermaidSource(unclosed).ok).toBe(false);
    expect(() => normalizeMermaidCode(unclosed)).toThrowError(
      expect.objectContaining({ code: "DIAGRAM_SYNTAX_INVALID" })
    );

    // 仅有 frontmatter 无正文或仅 1 行正文须拒绝
    expect(() => normalizeMermaidCode("---\nconfig:\n  theme: neutral\n---\nflowchart LR")).toThrowError(
      expect.objectContaining({ code: "DIAGRAM_SYNTAX_INVALID" })
    );

    // frontmatter 含危险 securityLevel（block / flow / 引号 / 大小写）或脚本/外链须拦截
    for (const unsafeFm of [
      "---\nconfig:\n  securityLevel: loose\n---\nflowchart LR\n  A --> B",
      '---\nconfig: { "SECURITYLEVEL": "loose" }\n---\nflowchart LR\n  A --> B',
      "---\nconfig: { theme: neutral, 'securityLevel' : loose }\n---\nflowchart LR\n  A --> B",
      "---\ntitle: <script>alert(1)</script>\n---\nflowchart LR\n  A --> B"
    ]) {
      expect(validateMermaidSource(unsafeFm)).toEqual(expect.objectContaining({ ok: false }));
      expect(() => normalizeMermaidCode(unsafeFm)).toThrowError(
        expect.objectContaining({ code: "UNSAFE_DIAGRAM" })
      );
    }

    // 双 frontmatter 与仅 frontmatter 均须拒绝
    const doubleFm = "---\nconfig:\n  theme: neutral\n---\n---\nconfig:\n  securityLevel: loose\n---\nflowchart LR\n  A --> B";
    expect(() => normalizeMermaidCode(doubleFm)).toThrowError(
      expect.objectContaining({ code: "DIAGRAM_SYNTAX_INVALID" })
    );
    expect(() => normalizeMermaidCode("---\nconfig:\n  theme: neutral\n---")).toThrowError(
      expect.objectContaining({ code: "DIAGRAM_SYNTAX_INVALID" })
    );
  });
});
