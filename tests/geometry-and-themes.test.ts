import { describe, expect, it, vi } from "vitest";
import {
  assertKnownMermaidPreset,
  buildMermaidConfig,
  createMermaidRenderer,
  DEFAULT_MERMAID_PADDING,
  DEFAULT_MERMAID_SCALE,
  frameMermaidSvg,
  isKnownMermaidPreset,
  listMermaidPresetMetadata,
  planMermaidRenderGeometry
} from "../src/index.js";

describe("markdown-mermaid 预设元数据、安全覆写与几何规划", () => {
  it("严格校验预设存在性并导出完整主题元数据", () => {
    expect(isKnownMermaidPreset("aurora-glass")).toBe(true);
    expect(isKnownMermaidPreset("non-existent-preset")).toBe(false);
    expect(assertKnownMermaidPreset(" midnight-glass ")).toBe("midnight-glass");
    expect(() => assertKnownMermaidPreset("unknown-theme")).toThrow("未知 Mermaid 主题预设");
    expect(() => assertKnownMermaidPreset("  ")).toThrow("未知 Mermaid 主题预设");

    const meta = listMermaidPresetMetadata();
    const midnight = meta.find((m) => m.name === "midnight-glass");
    const aurora = meta.find((m) => m.name === "aurora-glass");
    const print = meta.find((m) => m.name === "print");
    expect(midnight).toMatchObject({ darkMode: true, defaultBackground: "#0f172a" });
    expect(aurora).toMatchObject({ darkMode: false, defaultBackground: "#ffffff" });
    expect(print).toMatchObject({ darkMode: false, defaultBackground: "#ffffff" });
  });

  it("buildMermaidConfig 与 renderSvg 支持安全字体/字号/变量覆写并拦截危险参数", async () => {
    const cfg = buildMermaidConfig("editorial", "elk", {
      fontFamily: "'Noto Sans SC', sans-serif",
      fontSize: "15px",
      themeVariables: { primaryColor: "#2563eb" }
    });
    expect(cfg.securityLevel).toBe("strict");
    expect(cfg.fontFamily).toBe("'Noto Sans SC', sans-serif");
    expect((cfg.themeVariables as Record<string, string>).fontSize).toBe("15px");
    expect((cfg.themeVariables as Record<string, string>).primaryColor).toBe("#2563eb");

    expect(() =>
      buildMermaidConfig("editorial", "elk", { fontFamily: "sans; javascript:alert(1)" })
    ).toThrow("不安全");
    expect(() =>
      buildMermaidConfig("editorial", "elk", {
        themeVariables: { "bad key!": "#fff" }
      })
    ).toThrow("键名非法");
    expect(() =>
      buildMermaidConfig("editorial", "elk", {
        themeVariables: { primaryColor: "</style><script>" }
      })
    ).toThrow("不安全");

    const initSpy = vi.fn();
    const renderer = createMermaidRenderer({
      loader: async () => ({
        mermaid: {
          initialize: initSpy,
          render: async (id) => ({ svg: `<svg id="${id}" viewBox="0 0 200 100"><g/></svg>` })
        }
      })
    });

    await expect(
      renderer.renderSvg("flowchart TD\nA-->B", { preset: "missing", strictPreset: true })
    ).rejects.toThrow("未知 Mermaid 主题预设");

    await renderer.renderSvg("flowchart TD\nA-->B", {
      preset: "print",
      strictPreset: true,
      fontFamily: "SimSun",
      fontSize: "16px",
      themeVariables: { lineColor: "#000000" }
    });
    const usedCfg = initSpy.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(usedCfg.fontFamily).toBe("SimSun");
    expect((usedCfg.themeVariables as Record<string, string>).lineColor).toBe("#000000");
  });

  it("planMermaidRenderGeometry 支持 intrinsic / width / contain 与 outputWidth 反推倍率", () => {
    const intrinsicPlan = planMermaidRenderGeometry({ width: 480, height: 240 });
    expect(intrinsicPlan.fit).toBe("intrinsic");
    expect(intrinsicPlan.padding).toBe(DEFAULT_MERMAID_PADDING);
    expect(intrinsicPlan.scale).toBe(DEFAULT_MERMAID_SCALE);
    expect(intrinsicPlan.contentWidth).toBe(960);
    expect(intrinsicPlan.contentHeight).toBe(480);
    expect(intrinsicPlan.canvasWidth).toBe(992);
    expect(intrinsicPlan.canvasHeight).toBe(512);
    expect(intrinsicPlan.outputWidth).toBe(1984);
    expect(intrinsicPlan.outputHeight).toBe(1024);

    const widthPlan = planMermaidRenderGeometry(
      { width: 400, height: 200 },
      { width: 832, padding: 16, outputWidth: 2496 }
    );
    expect(widthPlan.fit).toBe("width");
    expect(widthPlan.contentWidth).toBe(800);
    expect(widthPlan.contentHeight).toBe(400);
    expect(widthPlan.scale).toBe(3);
    expect(widthPlan.outputWidth).toBe(2496);
    expect(widthPlan.outputHeight).toBe(1296);

    const widthByOut = planMermaidRenderGeometry(
      { width: 500, height: 250 },
      { fit: "width", outputWidth: 2000, padding: 0 }
    );
    expect(widthByOut.canvasWidth).toBe(1000);
    expect(widthByOut.outputWidth).toBe(2000);

    const containPlan = planMermaidRenderGeometry(
      { width: 400, height: 200 },
      { width: 1200, height: 900, padding: 20, scale: 2 }
    );
    expect(containPlan.fit).toBe("contain");
    expect(containPlan.contentWidth).toBe(1160);
    expect(containPlan.contentHeight).toBe(580);
    expect(containPlan.offsetX).toBe(20);
    expect(containPlan.offsetY).toBe(160);
    expect(containPlan.outputWidth).toBe(2400);
    expect(containPlan.outputHeight).toBe(1800);
  });

  it("planMermaidRenderGeometry 对非法倍率、无效尺寸与超限像素抛出 RangeError", () => {
    expect(() => planMermaidRenderGeometry({ width: 0, height: 100 })).toThrow(RangeError);
    expect(() => planMermaidRenderGeometry({ width: 400, height: 200 }, { scale: 5 })).toThrow(
      RangeError
    );
    expect(() =>
      planMermaidRenderGeometry({ width: 400, height: 200 }, { fit: "contain", width: 9000, height: 500, scale: 1 })
    ).toThrow(RangeError);
    expect(() =>
      planMermaidRenderGeometry({ width: 400, height: 200 }, { fit: "contain", width: 6000, height: 6000, padding: 0, scale: 1 })
    ).toThrow(RangeError);
  });

  it("frameMermaidSvg 支持实色底、透明底、嵌套 viewBox 与安全校验", () => {
    const rawSvg = `<svg id="ttl-mermaid-1" width="400" height="200" viewBox="-8 -8 416 216" style="max-width:400px"><g><foreignObject><div>a<br>b</div></foreignObject></g></svg>`;
    const plan = planMermaidRenderGeometry(
      { width: 416, height: 216 },
      { fit: "contain", width: 1000, height: 600, padding: 20 }
    );

    const solid = frameMermaidSvg(rawSvg, plan, { background: "#ffffff" });
    expect(solid).toContain('width="1000" height="600" viewBox="0 0 1000 600"');
    expect(solid).toContain('<rect width="100%" height="100%" fill="#ffffff"/>');
    expect(solid).toContain('viewBox="-8 -8 416 216"');
    expect(solid).toContain("<br/>");
    expect(solid).toContain('id="ttl-mermaid-1"');

    const transparent = frameMermaidSvg(rawSvg, plan, { background: "transparent" });
    expect(transparent).not.toContain("<rect width=\"100%\" height=\"100%\"");

    const noViewBox = frameMermaidSvg(`<svg width="300" height="150"><g/></svg>`, plan);
    expect(noViewBox).toContain('viewBox="0 0 300 150"');

    expect(() => frameMermaidSvg("<div>not svg</div>", plan)).toThrow("缺少 <svg>");
    expect(() =>
      frameMermaidSvg(rawSvg, plan, { background: "#fff;<script>" })
    ).toThrow("非法字符");
  });
});
