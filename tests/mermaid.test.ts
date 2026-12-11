import { describe, expect, it, vi } from "vitest";
import {
  buildExpandedMermaidSvgDataUrl,
  buildMermaidConfig,
  createMermaidRenderer,
  detectMermaidDiagramType,
  listMermaidPresets,
  MAX_MERMAID_SOURCE_CHARS,
  normalizeSvgForXml,
  parseSvgViewBoxSize,
  prepareLightboxMermaidSvg,
  prepareScopedMermaidSvg,
  registerMermaidPreset,
  renderMermaidPngDataUrl,
  renderMermaidSvg,
  resolveMermaidLayout,
  validateMermaidSource
} from "../src/index.js";

vi.mock("mermaid", () => ({
  default: {
    initialize: vi.fn(),
    registerLayoutLoaders: vi.fn(),
    render: vi.fn(async (id: string) => ({
      svg: `<svg id="${id}" viewBox="0 0 300 150"><g/></svg>`
    }))
  }
}));

vi.mock("@mermaid-js/layout-elk", () => ({
  default: [{ name: "elk" }]
}));

describe("markdown-mermaid 安全校验、图型识别与主题构建", () => {
  it("应准确识别 8 类 Mermaid 图型并忽略前置空行与注释", () => {
    expect(detectMermaidDiagramType("%% comment\n\nflowchart TD\nA-->B")).toBe("flowchart");
    expect(detectMermaidDiagramType("graph LR\nA-->B")).toBe("flowchart");
    expect(detectMermaidDiagramType("mindmap\n  root((总览))")).toBe("mindmap");
    expect(detectMermaidDiagramType("sequenceDiagram\nA->>B: hi")).toBe("sequenceDiagram");
    expect(detectMermaidDiagramType("stateDiagram-v2\n[*] --> Idle")).toBe("stateDiagram-v2");
    expect(detectMermaidDiagramType("erDiagram\nUSER ||--o{ ORDER : places")).toBe("erDiagram");
    expect(detectMermaidDiagramType("classDiagram\nclass Foo")).toBe("classDiagram");
    expect(detectMermaidDiagramType("gantt\ntitle G")).toBe("gantt");
    expect(detectMermaidDiagramType("timeline\ntitle T")).toBe("timeline");
    expect(detectMermaidDiagramType("unknownDiagram\nfoo")).toBe("unknown");
  });

  it("应合理推导 ELK 与 Dagre 布局策略", () => {
    expect(resolveMermaidLayout("flowchart TD\nA-->B")).toBe("elk");
    expect(resolveMermaidLayout("flowchart TD\nA-->B", "dagre")).toBe("dagre");
    expect(resolveMermaidLayout("sequenceDiagram\nA->>B: x", "elk")).toBe("dagre");
    expect(resolveMermaidLayout("classDiagram\nclass A")).toBe("elk");
  });

  it("应拦截空内容、超长源码、沙箱篡改指令与 XSS 脚本", () => {
    expect(validateMermaidSource("   ").ok).toBe(false);
    expect(validateMermaidSource(`flowchart TD\n${"a".repeat(MAX_MERMAID_SOURCE_CHARS + 1)}`).ok).toBe(false);
    expect(
      validateMermaidSource('%%{init: {"securityLevel": "loose"}}%%\nflowchart TD\nA-->B').ok
    ).toBe(false);
    expect(validateMermaidSource("flowchart TD\nA[<script>alert(1)</script>]-->B").ok).toBe(false);
    expect(validateMermaidSource('flowchart TD\nA-->B\nclick A "javascript:alert(1)"').ok).toBe(false);
    expect(validateMermaidSource("not-a-diagram\nfoo").ok).toBe(false);
    expect(validateMermaidSource("flowchart TD\nA-->B")).toEqual({
      diagramType: "flowchart",
      ok: true
    });
  });

  it("应内置 4 套预设主题并支持自定义注册覆盖", () => {
    expect(listMermaidPresets()).toEqual(
      expect.arrayContaining(["aurora-glass", "midnight-glass", "editorial", "print"])
    );
    const darkCfg = buildMermaidConfig("midnight-glass", "elk");
    expect(darkCfg.darkMode).toBe(true);
    expect(darkCfg.securityLevel).toBe("strict");
    expect(darkCfg.layout).toBe("elk");

    const editCfg = buildMermaidConfig("editorial", "dagre");
    expect(editCfg.darkMode).toBe(false);
    expect(editCfg.layout).toBe("dagre");

    expect(() =>
      registerMermaidPreset("   ", { darkMode: false, themeVariables: {} })
    ).toThrow("不能为空");

    registerMermaidPreset("custom-emerald", {
      darkMode: false,
      fontFamily: "Inter, sans-serif",
      themeVariables: { primaryColor: "#10b981" }
    });
    const customCfg = buildMermaidConfig("custom-emerald", "elk");
    expect(customCfg.fontFamily).toBe("Inter, sans-serif");
    expect((customCfg.themeVariables as Record<string, string>).primaryColor).toBe("#10b981");
  });
});

describe("markdown-mermaid 串行渲染队列与 ELK 自动降级", () => {
  it("应严格串行执行并发渲染并在 ELK 报错时自动降级 Dagre", async () => {
    const events: string[] = [];
    let currentLayout = "";
    const fakeMermaid = {
      registerLayoutLoaders: vi.fn(() => {
        events.push("register-elk");
      }),
      initialize: vi.fn((cfg: Record<string, unknown>) => {
        currentLayout = String(cfg.layout);
        events.push(`init:${currentLayout}:${String(cfg.darkMode)}`);
      }),
      render: vi.fn(async (id: string) => {
        events.push(`render-start:${id}:${currentLayout}`);
        if (currentLayout === "elk" && id.endsWith("-1")) {
          throw new Error("ELK worker failed");
        }
        await new Promise((r) => setTimeout(r, 10));
        events.push(`render-end:${id}`);
        return { svg: `<svg id="${id}" viewBox="0 0 200 100"><g/></svg>` };
      })
    };

    const renderer = createMermaidRenderer({
      idPrefix: "seq",
      loader: async () => ({ mermaid: fakeMermaid, elkLayouts: { elk: true } })
    });

    const [r1, r2] = await Promise.all([
      renderer.renderSvg("flowchart TD\nA-->B", { preset: "midnight-glass" }),
      renderer.renderSvg("flowchart TD\nC-->D", { preset: "aurora-glass" })
    ]);

    expect(r1.layoutUsed).toBe("dagre");
    expect(r1.svg).toContain('id="seq-2"');
    expect(r2.layoutUsed).toBe("elk");
    expect(fakeMermaid.registerLayoutLoaders).toHaveBeenCalledTimes(1);
    // 验证串行：第一张图的 dagre 完整结束之后才初始化第二张图
    const firstEndIdx = events.indexOf("render-end:seq-2");
    const secondInitIdx = events.indexOf("init:elk:false");
    expect(firstEndIdx).toBeGreaterThan(-1);
    expect(secondInitIdx).toBeGreaterThan(firstEndIdx);
  });

  it("未提供 elkLayouts 时自动使用 dagre 渲染且失败直抛异常", async () => {
    const renderer = createMermaidRenderer({
      loader: async () => ({
        elkLayouts: null,
        mermaid: {
          initialize: vi.fn(),
          render: vi.fn(async () => {
            throw new Error("syntax error");
          })
        }
      })
    });
    await expect(renderer.renderSvg("   ")).rejects.toThrow("结构图源码为空");
    await expect(renderer.renderSvg("flowchart TD\nA-->B")).rejects.toThrow("syntax error");
  });
});

describe("markdown-mermaid SVG 工具函数", () => {
  it("应正确解析 viewBox/宽高、补全 XML 自闭合与隔离作用域 ID", () => {
    expect(parseSvgViewBoxSize('<svg viewBox="0 0 640 320"></svg>')).toEqual({ width: 640, height: 320 });
    expect(parseSvgViewBoxSize('<svg width="400px" height="250"></svg>')).toEqual({ width: 400, height: 250 });

    const fixed = normalizeSvgForXml('<svg><foreignObject><br class="x"><hr>&nbsp;</foreignObject></svg>');
    expect(fixed).toContain('xmlns="http://www.w3.org/2000/svg"');
    expect(fixed).toContain('xmlns:xhtml="http://www.w3.org/1999/xhtml"');
    expect(fixed).toContain('<br class="x"/>');
    expect(fixed).toContain("<hr/>");
    expect(fixed).toContain("&#160;");

    const scoped = prepareScopedMermaidSvg('<svg id="m1"><style>#m1 .node{}</style></svg>', "modal");
    expect(scoped).toContain('id="m1-modal"');
    expect(scoped).toContain("#m1-modal .node");
    expect(prepareLightboxMermaidSvg("<svg><g/></svg>")).toBe("<svg><g/></svg>");

    const expanded = buildExpandedMermaidSvgDataUrl('<svg viewBox="0 0 320 160"><path/></svg>', "#0f172a", 1280);
    expect(expanded.width).toBe(1280);
    expect(expanded.height).toBe(640);
    expect(expanded.dataUrl.startsWith("data:image/svg+xml;charset=utf-8,")).toBe(true);
  });

  it("默认渲染入口 renderMermaidSvg 应使用懒加载引擎与 ELK 布局", async () => {
    const res = await renderMermaidSvg("flowchart TD\nA-->B");
    expect(res.layoutUsed).toBe("elk");
    expect(res.svg).toContain('id="ttl-mermaid-1"');
  });

  it("renderMermaidPngDataUrl 应处理浏览器 Canvas 渲染成功、上下文缺失与图片加载失败", async () => {
    const origImage = globalThis.Image;
    const origCreateElement = document.createElement.bind(document);

    class FakeImageSuccess {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_v: string) {
        queueMicrotask(() => this.onload?.());
      }
    }
    vi.stubGlobal("Image", FakeImageSuccess);

    const createSpy = vi.spyOn(document, "createElement").mockImplementation((tag: string) => {
      if (tag === "canvas") {
        return {
          width: 0,
          height: 0,
          getContext: () => ({
            fillStyle: "",
            fillRect: vi.fn(),
            scale: vi.fn(),
            drawImage: vi.fn()
          }),
          toDataURL: () => "data:image/png;base64,FAKEPNG"
        } as unknown as HTMLCanvasElement;
      }
      return origCreateElement(tag);
    });

    const png = await renderMermaidPngDataUrl('<svg viewBox="0 0 400 200"><rect/></svg>', "#ffffff");
    expect(png).toBe("data:image/png;base64,FAKEPNG");

    createSpy.mockImplementationOnce(() => ({
      width: 0,
      height: 0,
      getContext: () => null
    }) as unknown as HTMLCanvasElement);
    expect(await renderMermaidPngDataUrl('<svg viewBox="0 0 400 200"></svg>')).toBeNull();

    class FakeImageError {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_v: string) {
        queueMicrotask(() => this.onerror?.());
      }
    }
    vi.stubGlobal("Image", FakeImageError);
    expect(await renderMermaidPngDataUrl('<svg viewBox="0 0 400 200"></svg>')).toBeNull();

    createSpy.mockRestore();
    vi.stubGlobal("Image", origImage);
  });
});
