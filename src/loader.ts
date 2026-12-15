import type { CreateMermaidRendererOptions, MermaidRenderer } from "./renderer.js";
import { createMermaidRenderer } from "./renderer.js";
import type { MermaidEngineLike, MermaidEngineLoader, MermaidLayout, MermaidRenderOptions } from "./types.js";

/**
 * 使用静态字面量动态导入加载本地打包的 `mermaid`（不引用 `@mermaid-js/layout-elk`）。
 *
 * 适用于仅安装 `mermaid`、未安装可选 `@mermaid-js/layout-elk` 的 Vite / Rollup / Webpack 宿主。
 */
export const loadMermaidEngine: MermaidEngineLoader = async () => {
  const mermaidMod = await import("mermaid");
  const mermaid = ((mermaidMod as { default?: unknown }).default ??
    mermaidMod) as unknown as MermaidEngineLike;
  return { mermaid, elkLayouts: null };
};

/**
 * 创建绑定静态 `import("mermaid")` 加载器的渲染器实例（Dagre 布局）。
 *
 * @param options - 可选渲染器配置
 * @returns 串行渲染器实例
 */
export function createBundledMermaidRenderer(options: CreateMermaidRendererOptions = {}): MermaidRenderer {
  return createMermaidRenderer({
    ...options,
    loader: options.loader ?? loadMermaidEngine
  });
}

let bundledRenderer: MermaidRenderer | null = null;

/**
 * 使用共享静态打包渲染队列将 Mermaid 源码渲染为安全 SVG 字符串（仅依赖 `mermaid`）。
 *
 * @param rawCode - Mermaid 原始源码
 * @param options - 视觉主题与布局选项
 * @returns 实际使用布局与 SVG 字符串
 */
export function renderBundledMermaidSvg(
  rawCode: string,
  options: MermaidRenderOptions = {}
): Promise<{ layoutUsed: MermaidLayout; svg: string }> {
  if (bundledRenderer === null) {
    bundledRenderer = createBundledMermaidRenderer();
  }
  return bundledRenderer.renderSvg(rawCode, options);
}
