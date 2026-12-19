import type {
  MermaidEngineLike,
  MermaidEngineLoader,
  MermaidEngineLoaderContext,
  MermaidLayout,
  MermaidRenderOptions
} from "./types.js";
import { assertKnownMermaidPreset, buildMermaidConfig } from "./themes.js";
import { resolveMermaidLayout, validateMermaidSource } from "./validator.js";

/** 创建 Mermaid 渲染器实例的配置选项 */
export interface CreateMermaidRendererOptions {
  /** 可选自定义 Mermaid 引擎与 ELK 布局加载器 */
  loader?: MermaidEngineLoader;
  /** 生成 SVG DOM ID 的前缀（默认 `ttl-mermaid`） */
  idPrefix?: string;
}

/** 串行保护的 Mermaid 渲染器接口 */
export interface MermaidRenderer {
  /** 执行安全校验并使用串行队列渲染为 SVG，ELK 失败或缺失时自动无感降级 Dagre */
  renderSvg: (rawCode: string, options?: MermaidRenderOptions) => Promise<{ layoutUsed: MermaidLayout; svg: string }>;
}

async function defaultEngineLoader(
  ctx?: MermaidEngineLoaderContext
): Promise<{ mermaid: MermaidEngineLike; elkLayouts?: unknown | null }> {
  const mermaidPkg = "mermaid";
  const elkPkg = "@mermaid-js/layout-elk";
  let mermaidMod: { default?: unknown };
  try {
    mermaidMod = (await import(mermaidPkg)) as { default?: unknown };
  } catch (err) {
    throw new Error(
      `加载 Mermaid 引擎失败：若在 Vite/Rollup/Webpack 等打包器环境中运行，请改用 "@tidaltolabs/markdown-mermaid/loader" 或 "@tidaltolabs/markdown-mermaid/loader-elk"，或通过 createMermaidRenderer({ loader }) / setDefaultMermaidLoader(loader) 注入静态导入加载器。原始错误：${err instanceof Error ? err.message : String(err)}`
    );
  }
  const mermaid = ((mermaidMod as { default?: unknown }).default ?? mermaidMod) as unknown as MermaidEngineLike;
  if (ctx?.layout !== "elk") {
    return { mermaid, elkLayouts: null };
  }
  let elkLayouts: unknown | null = null;
  try {
    const elkMod = (await import(elkPkg)) as { default?: unknown };
    elkLayouts = (elkMod as { default?: unknown }).default ?? elkMod;
  } catch {
    // 宿主未安装可选 @mermaid-js/layout-elk 时，优雅降级为内置 Dagre 布局
    elkLayouts = null;
  }
  return { mermaid, elkLayouts };
}

/**
 * 构造隔离队列与按需懒加载能力的 Mermaid 安全渲染器实例。
 *
 * 设计要点：
 * - 通过内部串行 Promise 队列防止多图或切主题并发 `mermaid.initialize()` 相互覆盖全局配置；
 * - 对支持 ELK 的图型优先使用 ELK 布局，未安装 ELK 插件或极端语法导致 ELK 抛出异常时自动降级 Dagre。
 */
/** 按引擎实例共享最近一次 initialize 的配置指纹，避免多渲染器实例共享全局 mermaid 单例时跳过重置 */
const lastEngineConfigFingerprint = new WeakMap<MermaidEngineLike, string>();

export function createMermaidRenderer(options: CreateMermaidRendererOptions = {}): MermaidRenderer {
  const loader = options.loader ?? defaultEngineLoader;
  const idPrefix = options.idPrefix ?? "ttl-mermaid";
  let sequence = 0;
  let renderQueue: Promise<unknown> = Promise.resolve();
  let elkRegistered = false;
  let hasElkEngine = false;

  async function renderSvg(
    rawCode: string,
    renderOptions: MermaidRenderOptions = {}
  ): Promise<{ layoutUsed: MermaidLayout; svg: string }> {
    const check = validateMermaidSource(rawCode);
    if (!check.ok) {
      throw new Error(check.error || "结构图源码未通过安全校验");
    }

    const preset = renderOptions.preset ?? "aurora-glass";
    if (renderOptions.strictPreset && renderOptions.preset !== undefined) {
      assertKnownMermaidPreset(renderOptions.preset);
    }
    const requestedLayout = resolveMermaidLayout(rawCode, renderOptions.layout);
    const code = rawCode.trim();

    const task = renderQueue.then(async () => {
      const loaded = await loader({ layout: requestedLayout });
      const { mermaid, elkLayouts } = loaded;
      if (elkLayouts) {
        if (!elkRegistered && typeof mermaid.registerLayoutLoaders === "function") {
          mermaid.registerLayoutLoaders(elkLayouts);
          elkRegistered = true;
        }
        hasElkEngine = true;
      }

      const primaryLayout: MermaidLayout =
        requestedLayout === "elk" && !hasElkEngine ? "dagre" : requestedLayout;

      const renderWithLayout = async (targetLayout: MermaidLayout): Promise<string> => {
        const config = buildMermaidConfig(preset, targetLayout, {
          fontFamily: renderOptions.fontFamily,
          fontSize: renderOptions.fontSize,
          themeVariables: renderOptions.themeVariables
        });
        const fingerprint = JSON.stringify(config);
        if (lastEngineConfigFingerprint.get(mermaid) !== fingerprint) {
          mermaid.initialize(config);
          lastEngineConfigFingerprint.set(mermaid, fingerprint);
        }
        const renderId = `${idPrefix}-${++sequence}`;
        const result = await mermaid.render(renderId, code);
        return result.svg;
      };

      try {
        const svg = await renderWithLayout(primaryLayout);
        return { layoutUsed: primaryLayout, svg };
      } catch (err) {
        if (primaryLayout === "elk") {
          const svg = await renderWithLayout("dagre");
          return { layoutUsed: "dagre" as MermaidLayout, svg };
        }
        throw err;
      }
    });

    renderQueue = task.catch(() => undefined);
    return task;
  }

  return { renderSvg };
}

let customDefaultLoader: MermaidEngineLoader | null = null;
let defaultRenderer: MermaidRenderer | null = null;

/**
 * 注册或清除共享默认渲染器使用的 Mermaid 引擎加载器，同时重置默认渲染器实例缓存。
 *
 * 建议 Vite / Rollup / Webpack 宿主导入 `@tidaltolabs/markdown-mermaid/loader`
 * 或 `@tidaltolabs/markdown-mermaid/loader-elk` 后注入此方法，避免打包期静态解析缺失可选依赖。
 *
 * @param loader - 自定义引擎加载器；传入 `null` 恢复默认环境变量动态加载
 */
export function setDefaultMermaidLoader(loader: MermaidEngineLoader | null): void {
  customDefaultLoader = loader;
  defaultRenderer = null;
}

function getDefaultRenderer(): MermaidRenderer {
  if (defaultRenderer === null) {
    defaultRenderer = createMermaidRenderer({
      loader: customDefaultLoader ?? undefined
    });
  }
  return defaultRenderer;
}

/**
 * 使用共享默认渲染队列渲染 Mermaid 结构图为安全 SVG 字符串（默认 ELK 优先、异常降级 Dagre）。
 *
 * @param rawCode - Mermaid 原始源码
 * @param options - 视觉主题与布局选项
 * @returns 实际使用布局与 SVG 字符串
 */
export function renderMermaidSvg(
  rawCode: string,
  options: MermaidRenderOptions = {}
): Promise<{ layoutUsed: MermaidLayout; svg: string }> {
  return getDefaultRenderer().renderSvg(rawCode, options);
}
