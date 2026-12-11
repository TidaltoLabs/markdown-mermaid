/**
 * 从 SVG 的 viewBox 或宽高属性解析画布自然像素尺寸。
 *
 * @param svg - 渲染产出的 SVG 字符串
 * @returns 包含 `width` 与 `height` 的尺寸对象
 */
export function parseSvgViewBoxSize(svg: string): { height: number; width: number } {
  const viewBoxMatch = svg.match(
    /viewBox\s*=\s*["']\s*[-\d.]+\s+[-\d.]+\s+([\d.]+)\s+([\d.]+)\s*["']/i
  );
  if (viewBoxMatch) {
    const w = Number.parseFloat(viewBoxMatch[1] ?? "");
    const h = Number.parseFloat(viewBoxMatch[2] ?? "");
    if (Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0) {
      return { height: h, width: w };
    }
  }
  const wMatch = svg.match(/\bwidth\s*=\s*["']([\d.]+)(?:px)?["']/i);
  const hMatch = svg.match(/\bheight\s*=\s*["']([\d.]+)(?:px)?["']/i);
  const w = Number.parseFloat(wMatch?.[1] ?? "800");
  const h = Number.parseFloat(hMatch?.[1] ?? "520");
  return {
    height: Number.isFinite(h) && h > 0 ? h : 520,
    width: Number.isFinite(w) && w > 0 ? w : 800
  };
}

/**
 * 规范化 SVG 字符串为严格自闭合 XML，防止 `foreignObject` 内 `<br>` 等 HTML5 空标签导致 DataURL 裂图。
 *
 * @param svg - 原始 SVG 字符串
 * @returns 严格符合 XML 1.0 规范的 SVG 字符串
 */
export function normalizeSvgForXml(svg: string): string {
  let out = svg.trim();
  if (!/\bxmlns\s*=/.test(out)) {
    out = out.replace("<svg", '<svg xmlns="http://www.w3.org/2000/svg"');
  }
  if (/<foreignObject\b/i.test(out) && !/\bxmlns:xhtml\s*=/.test(out)) {
    out = out.replace("<svg", '<svg xmlns:xhtml="http://www.w3.org/1999/xhtml"');
  }
  out = out
    .replaceAll(/<(br|hr)(\s[^>]*)?(?<!\/)>/gi, (_m, tag: string, attrs?: string) => {
      const cleanAttrs = attrs ? attrs.trimEnd() : "";
      return `<${tag.toLowerCase()}${cleanAttrs}/>`;
    })
    .replaceAll("&nbsp;", "&#160;");
  return out;
}

/**
 * 为 SVG 根元素及内部引用选择器注入独立 ID 后缀，避免同页多容器（如弹窗与正文字卡）样式碰撞。
 *
 * @param svg - 原始内联 SVG
 * @param suffix - 作用域后缀（默认 `lightbox`）
 * @returns 隔离 ID 后的 SVG 字符串
 */
export function prepareScopedMermaidSvg(svg: string, suffix = "lightbox"): string {
  const idMatch = svg.match(/<svg\b[^>]*\bid\s*=\s*["']([^"']+)["']/i);
  const rootId = idMatch?.[1];
  if (!rootId) {
    return svg;
  }
  const escapedId = rootId.replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);
  return svg.replaceAll(new RegExp(escapedId, "g"), `${rootId}-${suffix}`);
}

/** 向后兼容别名：为全屏灯箱生成独立 ID 作用域的内联 SVG */
export const prepareLightboxMermaidSvg = prepareScopedMermaidSvg;

/**
 * 将渲染后的 SVG 封装为带明确宽高、底色与严格 XML 命名空间的矢量 Data URL。
 *
 * @param svg - 原始内联 SVG
 * @param backgroundColor - 画布填充底色（默认 `#ffffff`）
 * @param minPreviewWidth - 目标最小放大宽度（默认 `1280`）
 * @returns 矢量 Data URL 与目标宽高
 */
export function buildExpandedMermaidSvgDataUrl(
  svg: string,
  backgroundColor = "#ffffff",
  minPreviewWidth = 1280
): { dataUrl: string; height: number; width: number } {
  const natural = parseSvgViewBoxSize(svg);
  const scale = natural.width < minPreviewWidth ? minPreviewWidth / natural.width : 1;
  const targetWidth = Math.max(minPreviewWidth, Math.min(4800, Math.round(natural.width * scale)));
  const targetHeight = Math.max(240, Math.round(natural.height * (targetWidth / natural.width)));

  let normalized = normalizeSvgForXml(svg);
  normalized = normalized.replace(/<svg\b([^>]*)>/i, (_full, attrs: string) => {
    const cleanedAttrs = attrs
      .replaceAll(/\swidth\s*=\s*["'][^"']*["']/gi, "")
      .replaceAll(/\sheight\s*=\s*["'][^"']*["']/gi, "")
      .replaceAll(/\sstyle\s*=\s*["'][^"']*["']/gi, "");
    return `<svg${cleanedAttrs} width="${targetWidth}" height="${targetHeight}" style="background:${backgroundColor}">`;
  });

  return {
    dataUrl: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(normalized)}`,
    height: targetHeight,
    width: targetWidth
  };
}

/**
 * 在浏览器环境使用离屏 Canvas 将 SVG 栅格化为高清超采样 PNG Data URL。
 *
 * @param svg - 原始内联 SVG
 * @param backgroundColor - 背景底色（默认 `#ffffff`）
 * @returns Base64 PNG Data URL，非浏览器或渲染异常返回 null
 */
export async function renderMermaidPngDataUrl(
  svg: string,
  backgroundColor = "#ffffff"
): Promise<null | string> {
  if (typeof document === "undefined" || typeof Image === "undefined") {
    return null;
  }
  const { dataUrl, height, width } = buildExpandedMermaidSvgDataUrl(svg, backgroundColor, 1360);
  const ratio = width * height * 9 <= 32_000_000 ? 3 : 2;

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = width * ratio;
        canvas.height = height * ratio;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.fillStyle = backgroundColor;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.scale(ratio, ratio);
        ctx.drawImage(img, 0, 0, width, height);
        const pngUrl = canvas.toDataURL("image/png");
        canvas.width = 0;
        canvas.height = 0;
        resolve(pngUrl);
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}
