import { normalizeSvgForXml, parseSvgViewBoxSize } from "./svg-utils.js";
import type {
  MermaidFitMode,
  MermaidGeometryInput,
  MermaidGeometryLimits,
  MermaidGeometryPlan
} from "./types.js";

export const DEFAULT_MERMAID_SCALE = 2;
export const DEFAULT_MERMAID_PADDING = 16;
export const DEFAULT_MERMAID_MIN_WIDTH = 960;
export const DEFAULT_MERMAID_CONTAIN_WIDTH = 1280;
export const DEFAULT_MERMAID_CONTAIN_HEIGHT = 720;
export const DEFAULT_MERMAID_MAX_EDGE_PX = 8192;
export const DEFAULT_MERMAID_MAX_TOTAL_PIXELS = 33_554_432;

const UNSAFE_COLOR_PATTERN = /[<>"';()\\]/u;

function assertPositiveFinite(value: number, label: string, min = 1): number {
  if (!Number.isFinite(value) || value < min) {
    throw new RangeError(`${label} 必须是大于等于 ${min} 的有限数字`);
  }
  return Math.round(value);
}

function assertValidScale(scale: number, minScale: number, maxScale: number): number {
  if (!Number.isFinite(scale) || scale < minScale || scale > maxScale) {
    throw new RangeError(`scale 必须在 ${minScale} 到 ${maxScale} 之间`);
  }
  return Math.round(scale * 1000) / 1000;
}

/**
 * 基于 Mermaid SVG 自然尺寸与用户规格参数，计算逻辑画布尺寸、居中偏移、超分倍率与物理输出像素，并执行安全像素上限校验。
 *
 * @param naturalSize 源 SVG 的自然像素宽高（通常由 `parseSvgViewBoxSize` 解析）
 * @param input 宿主或调用方提供的可选适配模式、目标尺寸、留白与倍率参数
 * @param limits 可选像素边界配置
 * @returns 完整的 Mermaid 几何与超分规划
 * @throws RangeError 尺寸、倍率非法或超出像素上限时抛出
 */
export function planMermaidRenderGeometry(
  naturalSize: { width: number; height: number },
  input: MermaidGeometryInput = {},
  limits: MermaidGeometryLimits = {}
): MermaidGeometryPlan {
  const naturalWidth = assertPositiveFinite(naturalSize.width, "naturalWidth", 1);
  const naturalHeight = assertPositiveFinite(naturalSize.height, "naturalHeight", 1);

  const maxEdgePx = limits.maxEdgePx ?? DEFAULT_MERMAID_MAX_EDGE_PX;
  const maxTotalPixels = limits.maxTotalPixels ?? DEFAULT_MERMAID_MAX_TOTAL_PIXELS;
  const minScale = limits.minScale ?? 1;
  const maxScale = limits.maxScale ?? 4;

  const padding =
    input.padding === undefined
      ? DEFAULT_MERMAID_PADDING
      : Math.min(512, assertPositiveFinite(input.padding, "padding", 0));

  const minWidth =
    input.minWidth === undefined
      ? DEFAULT_MERMAID_MIN_WIDTH
      : assertPositiveFinite(input.minWidth, "minWidth", 64);

  const fit: MermaidFitMode =
    input.fit ??
    (input.width !== undefined && input.height !== undefined
      ? "contain"
      : input.width !== undefined
        ? "width"
        : "intrinsic");

  const explicitOutW =
    input.outputWidth !== undefined
      ? assertPositiveFinite(input.outputWidth, "outputWidth", 64)
      : undefined;
  const explicitOutH =
    input.outputHeight !== undefined
      ? assertPositiveFinite(input.outputHeight, "outputHeight", 64)
      : undefined;

  let contentWidth: number;
  let contentHeight: number;
  let canvasWidth: number;
  let canvasHeight: number;
  let offsetX: number;
  let offsetY: number;

  if (fit === "intrinsic") {
    const baseScale = naturalWidth < minWidth ? minWidth / naturalWidth : 1;
    contentWidth = Math.max(64, Math.min(4800, Math.round(naturalWidth * baseScale)));
    contentHeight = Math.max(64, Math.round(naturalHeight * (contentWidth / naturalWidth)));
    canvasWidth = contentWidth + padding * 2;
    canvasHeight = contentHeight + padding * 2;
    offsetX = padding;
    offsetY = padding;
  } else if (fit === "width") {
    const requestedCanvasW =
      input.width !== undefined
        ? assertPositiveFinite(input.width, "width", 64)
        : explicitOutW !== undefined && input.scale === undefined
          ? Math.max(64, Math.round(explicitOutW / DEFAULT_MERMAID_SCALE))
          : minWidth;
    const innerWidth = Math.max(32, requestedCanvasW - padding * 2);
    contentWidth = innerWidth;
    contentHeight = Math.max(32, Math.round(naturalHeight * (innerWidth / naturalWidth)));
    canvasWidth = requestedCanvasW;
    canvasHeight = contentHeight + padding * 2;
    offsetX = padding;
    offsetY = padding;
  } else {
    canvasWidth =
      input.width !== undefined
        ? assertPositiveFinite(input.width, "width", 64)
        : DEFAULT_MERMAID_CONTAIN_WIDTH;
    canvasHeight =
      input.height !== undefined
        ? assertPositiveFinite(input.height, "height", 64)
        : DEFAULT_MERMAID_CONTAIN_HEIGHT;
    const innerW = Math.max(32, canvasWidth - padding * 2);
    const innerH = Math.max(32, canvasHeight - padding * 2);
    const ratio = Math.min(innerW / naturalWidth, innerH / naturalHeight);
    contentWidth = Math.max(16, Math.round(naturalWidth * ratio));
    contentHeight = Math.max(16, Math.round(naturalHeight * ratio));
    offsetX = Math.round((canvasWidth - contentWidth) / 2);
    offsetY = Math.round((canvasHeight - contentHeight) / 2);
  }

  let scale: number;
  if (input.scale !== undefined) {
    scale = assertValidScale(input.scale, minScale, maxScale);
  } else if (explicitOutW !== undefined || explicitOutH !== undefined) {
    const candidates: number[] = [];
    if (explicitOutW !== undefined) candidates.push(explicitOutW / canvasWidth);
    if (explicitOutH !== undefined) candidates.push(explicitOutH / canvasHeight);
    const derived = Math.min(...candidates);
    scale = assertValidScale(Math.max(minScale, Math.min(maxScale, derived)), minScale, maxScale);
  } else {
    scale = assertValidScale(DEFAULT_MERMAID_SCALE, minScale, maxScale);
  }

  const outputWidth = Math.round(canvasWidth * scale);
  const outputHeight = Math.round(canvasHeight * scale);

  if (outputWidth > maxEdgePx || outputHeight > maxEdgePx) {
    throw new RangeError(
      `Mermaid 输出物理尺寸（${outputWidth}x${outputHeight}）超过单边上限 ${maxEdgePx}px`
    );
  }
  if (outputWidth * outputHeight > maxTotalPixels) {
    throw new RangeError(
      `Mermaid 输出总像素（${outputWidth * outputHeight}）超过上限 ${maxTotalPixels}`
    );
  }

  return {
    fit,
    naturalWidth,
    naturalHeight,
    contentWidth,
    contentHeight,
    offsetX,
    offsetY,
    padding,
    canvasWidth,
    canvasHeight,
    scale,
    outputWidth,
    outputHeight
  };
}

function parseSourceViewBox(svg: string): string {
  const match = /viewBox\s*=\s*["']\s*([-\d.]+\s+[-\d.]+\s+[\d.]+\s+[\d.]+)\s*["']/i.exec(svg);
  if (match?.[1]) {
    return match[1].trim().replace(/\s+/g, " ");
  }
  const size = parseSvgViewBoxSize(svg);
  return `0 0 ${size.width} ${size.height}`;
}

/**
 * 使用嵌套矢量框装结构将 Mermaid 原始 SVG 打包到精确几何画布，保留原始 SVG 内部 ID 作用域、样式及透明/实色背景。
 *
 * @param svg 原始 Mermaid 输出 SVG 字符串
 * @param geometry 由 `planMermaidRenderGeometry` 产出的规划结果
 * @param options 可选背景色（支持 `"transparent"` 或常规安全颜色串）
 * @returns 严格规范化、自带独立 XML 命名空间与精确尺寸的矢量 SVG
 */
export function frameMermaidSvg(
  svg: string,
  geometry: MermaidGeometryPlan,
  options: { background?: string | undefined } = {}
): string {
  const normalized = normalizeSvgForXml(svg);
  const svgMatch = /<svg\b([^>]*)>([\s\S]*)<\/svg>\s*$/i.exec(normalized);
  if (!svgMatch) {
    throw new Error("无效的 Mermaid SVG 内容：缺少 <svg> 根元素");
  }

  const rawAttrs = svgMatch[1] ?? "";
  const innerBody = svgMatch[2] ?? "";
  const sourceViewBox = parseSourceViewBox(normalized);

  const cleanedInnerAttrs = rawAttrs
    .replaceAll(/\swidth\s*=\s*["'][^"']*["']/gi, "")
    .replaceAll(/\sheight\s*=\s*["'][^"']*["']/gi, "")
    .replaceAll(/\sx\s*=\s*["'][^"']*["']/gi, "")
    .replaceAll(/\sy\s*=\s*["'][^"']*["']/gi, "")
    .replaceAll(/\sstyle\s*=\s*["'][^"']*["']/gi, "")
    .replaceAll(/\sviewBox\s*=\s*["'][^"']*["']/gi, "")
    .replaceAll(/\spreserveAspectRatio\s*=\s*["'][^"']*["']/gi, "");

  let bgLayer = "";
  const bg = options.background?.trim();
  if (bg && bg.toLowerCase() !== "transparent") {
    if (UNSAFE_COLOR_PATTERN.test(bg)) {
      throw new Error("background 包含非法字符");
    }
    bgLayer = `<rect width="100%" height="100%" fill="${bg}"/>`;
  }

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"` +
    ` width="${geometry.canvasWidth}" height="${geometry.canvasHeight}"` +
    ` viewBox="0 0 ${geometry.canvasWidth} ${geometry.canvasHeight}">` +
    bgLayer +
    `<svg${cleanedInnerAttrs} x="${geometry.offsetX}" y="${geometry.offsetY}"` +
    ` width="${geometry.contentWidth}" height="${geometry.contentHeight}"` +
    ` viewBox="${sourceViewBox}" preserveAspectRatio="xMidYMid meet">` +
    `${innerBody}</svg></svg>`
  );
}
