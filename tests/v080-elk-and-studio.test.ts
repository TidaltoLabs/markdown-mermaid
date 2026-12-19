import { describe, expect, it, vi } from "vitest";
import { createMermaidRenderer } from "../src/renderer.js";
import {
  DEFAULT_MERMAID_TEMPLATES,
  detectMermaidDiagramType,
  detectMermaidFlowchartDirection,
  listMermaidPresetMetadata,
  MERMAID_DIAGRAM_PALETTES,
  rewriteFlowchartDirection,
  setMermaidFlowchartDirection
} from "../src/studio.js";
import { resetBundledMermaidElkCache, loadMermaidWithElkEngine } from "../src/loader-elk.js";

describe("markdown-mermaid v0.8.0 按需 ELK、initialize 去重与 ./studio", () => {
  it("非 ELK 图不触发 ELK 导入，相同配置仅 initialize 一次", async () => {
    const initialize = vi.fn();
    const render = vi.fn(async () => ({ svg: "<svg></svg>" }));
    const registerLayoutLoaders = vi.fn();
    const mermaid = { initialize, render, registerLayoutLoaders };
    const loader = vi.fn(async (ctx?: { layout?: string }) => ({
      mermaid,
      elkLayouts: ctx?.layout === "elk" ? [{ name: "elk" }] : null
    }));

    const renderer = createMermaidRenderer({ loader });
    await renderer.renderSvg("sequenceDiagram\n  A->>B: hi", { preset: "editorial" });
    await renderer.renderSvg("erDiagram\n  A ||--o{ B : has", { preset: "editorial" });

    expect(loader).toHaveBeenNthCalledWith(1, { layout: "dagre" });
    expect(loader).toHaveBeenNthCalledWith(2, { layout: "dagre" });
    expect(registerLayoutLoaders).not.toHaveBeenCalled();
    expect(initialize).toHaveBeenCalledTimes(1);

    await renderer.renderSvg("flowchart LR\n  A --> B", { layout: "elk", preset: "editorial" });
    expect(loader).toHaveBeenNthCalledWith(3, { layout: "elk" });
    expect(registerLayoutLoaders).toHaveBeenCalledTimes(1);
    expect(initialize).toHaveBeenCalledTimes(2);
  });

  it("loadMermaidWithElkEngine 仅在 ctx.layout === 'elk' 时加载 @mermaid-js/layout-elk", async () => {
    resetBundledMermaidElkCache();
    const dagreLoaded = await loadMermaidWithElkEngine({ layout: "dagre" });
    expect(dagreLoaded.mermaid).toBeDefined();
    expect(dagreLoaded.elkLayouts).toBeNull();

    const noCtxLoaded = await loadMermaidWithElkEngine();
    expect(noCtxLoaded.elkLayouts).toBeNull();

    const elkLoaded = await loadMermaidWithElkEngine({ layout: "elk" });
    expect(elkLoaded.mermaid).toBeDefined();
    // 若环境中已安装 @mermaid-js/layout-elk 则非空，否则优雅返回 null
    const elkLoadedAgain = await loadMermaidWithElkEngine({ layout: "elk" });
    expect(elkLoadedAgain.elkLayouts).toBe(elkLoaded.elkLayouts);
  });

  it("./studio 复用包内图型识别/预设元数据且无特定产品文案", () => {
    expect(DEFAULT_MERMAID_TEMPLATES.length).toBe(6);
    for (const tpl of DEFAULT_MERMAID_TEMPLATES) {
      expect(tpl.code).not.toContain("MorphDoc");
      expect(MERMAID_DIAGRAM_PALETTES[detectMermaidDiagramType(tpl.code)]).toBeDefined();
    }
    expect(listMermaidPresetMetadata().length).toBeGreaterThanOrEqual(4);
    expect(detectMermaidFlowchartDirection("flowchart TB\n A-->B")).toBe("TD");
    expect(detectMermaidFlowchartDirection("graph RL\n A-->B")).toBe("RL");
    expect(detectMermaidFlowchartDirection("A-->B")).toBe("LR");

    expect(rewriteFlowchartDirection("flowchart LR\n  A --> B", "TD")).toBe("flowchart TD\n  A --> B");
    expect(setMermaidFlowchartDirection("A --> B", "BT")).toBe("flowchart BT\nA --> B");
    expect(rewriteFlowchartDirection("sequenceDiagram\nA->>B: hi", "TD")).toBe("sequenceDiagram\nA->>B: hi");

    // YAML frontmatter 下方向识别与改写不破坏前置配置区块
    const fmFlow = "---\nconfig:\n  layout: elk\n  title: graph TD\n---\n%% comment\nflowchart LR\n  A[输入] --> B[输出]";
    expect(detectMermaidFlowchartDirection(fmFlow)).toBe("LR");
    expect(rewriteFlowchartDirection(fmFlow, "TD")).toBe(
      "---\nconfig:\n  layout: elk\n  title: graph TD\n---\n%% comment\nflowchart TD\n  A[输入] --> B[输出]"
    );

    const fmHeadless = "---\nconfig:\n  layout: elk\n---\nA --> B";
    expect(detectMermaidFlowchartDirection(fmHeadless)).toBe("LR");
    expect(rewriteFlowchartDirection(fmHeadless, "BT")).toBe(
      "---\nconfig:\n  layout: elk\n---\nflowchart BT\nA --> B"
    );

    const fmSeq = "---\nconfig:\n  theme: neutral\n---\nsequenceDiagram\n  U->>S: 请求";
    expect(rewriteFlowchartDirection(fmSeq, "TD")).toBe(fmSeq);

    const fmTb = "---\nconfig:\n  layout: elk\n---\nflowchart TB\n  A --> B";
    expect(detectMermaidFlowchartDirection(fmTb)).toBe("TD");

    const fmOnlyHeader = "---\nconfig:\n  layout: elk\n---\n%% only comment";
    expect(detectMermaidFlowchartDirection(fmOnlyHeader)).toBe("LR");

    const doubleFm = "---\nconfig:\n  theme: neutral\n---\n---\nconfig:\n  layout: elk\n---\nflowchart LR\n  A --> B";
    expect(rewriteFlowchartDirection(doubleFm, "TD")).toBe(doubleFm);
  });
});
