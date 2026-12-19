import type { CreateMermaidRendererOptions, MermaidRenderer } from "./renderer.js";
import { createMermaidRenderer } from "./renderer.js";
import type {
  MermaidEngineLike,
  MermaidEngineLoader,
  MermaidEngineLoaderContext,
  MermaidLayout,
  MermaidRenderOptions
} from "./types.js";

let mermaidPromise: Promise<MermaidEngineLike> | null = null;
let elkPromise: Promise<unknown | null> | null = null;

async function loadMermaidCore(): Promise<MermaidEngineLike> {
  if (!mermaidPromise) {
    mermaidPromise = import("mermaid")
      .then(
        (mermaidMod) => ((mermaidMod as { default?: unknown }).default ?? mermaidMod) as unknown as MermaidEngineLike
      )
      .catch((err) => {
        mermaidPromise = null;
        throw err;
      });
  }
  return mermaidPromise;
}

async function loadElkPlugin(): Promise<unknown | null> {
  if (!elkPromise) {
    elkPromise = import("@mermaid-js/layout-elk")
      .then((elkMod) => (elkMod as { default?: unknown }).default ?? elkMod)
      .catch(() => {
        // 瞬时加载失败时不永久缓存 null，允许后续重试
        elkPromise = null;
        return null;
      });
  }
  return elkPromise;
}

/**
 * 清理共享的 Mermaid / ELK 模块加载缓存（供测试隔离验证条件懒加载）。
 */
export function resetBundledMermaidElkCache(): void {
  mermaidPromise = null;
  elkPromise = null;
}

/**
 * 使用静态字面量动态导入按需加载本地打包的 `mermaid` 与可选 `@mermaid-js/layout-elk`：
 * - 仅当 `ctx?.layout === "elk"` 时才触发 `@mermaid-js/layout-elk` 动态导入（避免非 ELK 图强拉 1.41 MB `elkjs`）；
 * - 若未传入 `ctx` 或为 `"dagre"`，直接返回 `{ mermaid, elkLayouts: null }`。
 */
export const loadMermaidWithElkEngine: MermaidEngineLoader = async (ctx?: MermaidEngineLoaderContext) => {
  const mermaid = await loadMermaidCore();
  if (ctx?.layout !== "elk") {
    return { mermaid, elkLayouts: null };
  }
  const elkLayouts = await loadElkPlugin();
  return { mermaid, elkLayouts };
};

/**
 * 创建绑定按需 ELK 加载器的渲染器实例。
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
 * 使用共享按需 ELK 渲染队列将 Mermaid 源码渲染为安全 SVG 字符串（ELK 失败时自动降级 Dagre）。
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
