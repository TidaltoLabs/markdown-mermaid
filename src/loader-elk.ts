import type { CreateMermaidRendererOptions, MermaidRenderer } from "./renderer.js";
import { createMermaidRenderer } from "./renderer.js";
import type { MermaidEngineLike, MermaidEngineLoader, MermaidLayout, MermaidRenderOptions } from "./types.js";

/**
 * 使用静态字面量动态导入加载本地打包的 `mermaid` 与 `@mermaid-js/layout-elk`。
 *
 * 适用于同时安装了 `mermaid` 与 `@mermaid-js/layout-elk` 的 Vite / Rollup / Webpack 宿主，
 * 确保生产打包正确拆分按需 chunk 且优先启用 ELK 分层布局。
 */
export const loadMermaidWithElkEngine: MermaidEngineLoader = async () => {
  const mermaidMod = await import("mermaid");
  const mermaid = ((mermaidMod as { default?: unknown }).default ??
    mermaidMod) as unknown as MermaidEngineLike;
  let elkLayouts: unknown | null = null;
  try {
    const elkMod = await import("@mermaid-js/layout-elk");
    elkLayouts = (elkMod as { default?: unknown }).default ?? elkMod;
  } catch {
    // 浏览器运行期加载 ELK 失败时优雅降级为内置 Dagre
    elkLayouts = null;
  }
  return { mermaid, elkLayouts };
};

/**
 * 创建绑定静态 `mermaid` + `@mermaid-js/layout-elk` 加载器的渲染器实例。
 *
 * @param options - 可选渲染器配置
 * @returns 串行渲染器实例
 */
export function createBundledMermaidElkRenderer(options: CreateMermaidRendererOptions = {}): MermaidRenderer {
  return createMermaidRenderer({
    ...options,
    loader: options.loader ?? loadMermaidWithElkEngine
  });
}

let bundledElkRenderer: MermaidRenderer | null = null;

/**
 * 使用共享静态 ELK 渲染队列将 Mermaid 源码渲染为安全 SVG 字符串（ELK 失败时自动降级 Dagre）。
 *
 * @param rawCode - Mermaid 原始源码
 * @param options - 视觉主题与布局选项
 * @returns 实际使用布局与 SVG 字符串
 */
export function renderBundledMermaidElkSvg(
  rawCode: string,
  options: MermaidRenderOptions = {}
): Promise<{ layoutUsed: MermaidLayout; svg: string }> {
  if (bundledElkRenderer === null) {
    bundledElkRenderer = createBundledMermaidElkRenderer();
  }
  return bundledElkRenderer.renderSvg(rawCode, options);
}
