import { afterEach, describe, expect, it, vi } from "vitest";
import { renderMermaidSvg, setDefaultMermaidLoader } from "../src/index.js";
import {
  createBundledMermaidRenderer,
  loadMermaidEngine,
  renderBundledMermaidSvg
} from "../src/loader.js";
import {
  createBundledMermaidElkRenderer,
  loadMermaidWithElkEngine,
  renderBundledMermaidElkSvg
} from "../src/loader-elk.js";

const mockMermaid = {
  initialize: vi.fn(),
  registerLayoutLoaders: vi.fn(),
  render: vi.fn(async (id: string) => ({
    svg: `<svg id="${id}" viewBox="0 0 320 160"><g/></svg>`
  }))
};

vi.mock("mermaid", () => ({
  default: mockMermaid
}));

vi.mock("@mermaid-js/layout-elk", () => ({
  default: [{ name: "elk-loader" }]
}));

describe("markdown-mermaid 子路径静态 Loader 与默认加载器覆写", () => {
  afterEach(() => {
    setDefaultMermaidLoader(null);
    vi.clearAllMocks();
  });

  it("loader 子路径应仅静态加载 mermaid 而不注册 ELK，并以 dagre 渲染", async () => {
    const loaded = await loadMermaidEngine();
    expect(loaded.mermaid).toBe(mockMermaid);
    expect(loaded.elkLayouts).toBeNull();

    const r1 = await createBundledMermaidRenderer({ idPrefix: "dagre-only" }).renderSvg("flowchart TD\nA-->B");
    expect(r1.layoutUsed).toBe("dagre");
    expect(r1.svg).toContain('id="dagre-only-1"');

    const r2 = await renderBundledMermaidSvg("flowchart TD\nA-->B");
    expect(r2.layoutUsed).toBe("dagre");
  });

  it("loader-elk 子路径应静态加载 mermaid 与 ELK 并优先以 elk 渲染", async () => {
    const loaded = await loadMermaidWithElkEngine({ layout: "elk" });
    expect(loaded.mermaid).toBe(mockMermaid);
    expect(loaded.elkLayouts).toEqual([{ name: "elk-loader" }]);

    const r1 = await createBundledMermaidElkRenderer({ idPrefix: "elk-only" }).renderSvg("flowchart TD\nA-->B");
    expect(r1.layoutUsed).toBe("elk");
    expect(r1.svg).toContain('id="elk-only-1"');

    const r2 = await renderBundledMermaidElkSvg("flowchart TD\nA-->B");
    expect(r2.layoutUsed).toBe("elk");
  });

  it("setDefaultMermaidLoader 应允许宿主切换默认加载器并在设为 null 后重置缓存", async () => {
    const customSvg = vi.fn(async () => ({ svg: '<svg id="custom-1"></svg>' }));
    setDefaultMermaidLoader(async () => ({
      mermaid: {
        initialize: vi.fn(),
        render: customSvg
      },
      elkLayouts: null
    }));

    const customRes = await renderMermaidSvg("flowchart TD\nA-->B");
    expect(customRes.layoutUsed).toBe("dagre");
    expect(customRes.svg).toContain('id="custom-1"');
    expect(customSvg).toHaveBeenCalledTimes(1);

    setDefaultMermaidLoader(null);
    const restoredRes = await renderMermaidSvg("flowchart TD\nA-->B");
    expect(restoredRes.layoutUsed).toBe("elk");
    expect(mockMermaid.render).toHaveBeenCalled();
  });

  it("loader-elk 当 ELK 模块加载抛错时应优雅降级为 elkLayouts=null 并使用 dagre", async () => {
    vi.resetModules();
    vi.doMock("mermaid", () => ({ default: mockMermaid }));
    vi.doMock("@mermaid-js/layout-elk", () => {
      throw new Error("missing elk");
    });
    const mod = await import("../src/loader-elk.js");
    const loaded = await mod.loadMermaidWithElkEngine();
    expect(loaded.mermaid).toBe(mockMermaid);
    expect(loaded.elkLayouts).toBeNull();
    const res = await mod.renderBundledMermaidElkSvg("flowchart TD\nA-->B");
    expect(res.layoutUsed).toBe("dagre");
    vi.doMock("@mermaid-js/layout-elk", () => ({ default: [{ name: "elk-loader" }] }));
  });

  it("defaultEngineLoader 缺失 mermaid 时应抛出明确的打包器引导错误", async () => {
    vi.resetModules();
    vi.doMock("mermaid", () => {
      throw new Error("module not found");
    });
    const rendererMod = await import("../src/renderer.js");
    await expect(rendererMod.renderMermaidSvg("flowchart TD\nA-->B")).rejects.toThrow(
      "@tidaltolabs/markdown-mermaid/loader"
    );
    vi.doMock("mermaid", () => ({ default: mockMermaid }));
  });
});
