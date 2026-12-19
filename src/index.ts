export {
  buildExpandedMermaidSvgDataUrl,
  normalizeSvgForXml,
  parseSvgViewBoxSize,
  prepareLightboxMermaidSvg,
  prepareScopedMermaidSvg,
  renderMermaidPngDataUrl
} from "./svg-utils.js";
export {
  createMermaidRenderer,
  renderMermaidSvg,
  setDefaultMermaidLoader,
  type CreateMermaidRendererOptions,
  type MermaidRenderer
} from "./renderer.js";
export {
  DEFAULT_MERMAID_CONTAIN_HEIGHT,
  DEFAULT_MERMAID_CONTAIN_WIDTH,
  DEFAULT_MERMAID_MAX_EDGE_PX,
  DEFAULT_MERMAID_MAX_TOTAL_PIXELS,
  DEFAULT_MERMAID_MIN_WIDTH,
  DEFAULT_MERMAID_PADDING,
  DEFAULT_MERMAID_SCALE,
  frameMermaidSvg,
  planMermaidRenderGeometry
} from "./geometry.js";
export {
  assertKnownMermaidPreset,
  buildMermaidConfig,
  isKnownMermaidPreset,
  listMermaidPresetMetadata,
  listMermaidPresets,
  MERMAID_FONT_FAMILY,
  registerMermaidPreset
} from "./themes.js";
export {
  detectMermaidDiagramType,
  ELK_COMPATIBLE_TYPES,
  MAX_MERMAID_SOURCE_CHARS,
  resolveMermaidLayout,
  validateMermaidSource
} from "./validator.js";
export {
  hasUnsafeFrontmatterConfig,
  MAX_MERMAID_SOURCE_BYTES,
  MERMAID_DANGEROUS_RE,
  MERMAID_UNSAFE_CLICK_RE,
  MermaidFenceError,
  normalizeMermaidCode,
  splitMermaidFrontmatter,
  SUPPORTED_MERMAID_DIAGRAM_TYPES,
  type MermaidErrorCode,
  type MermaidFrontmatterSplit,
  type NormalizedMermaidResult
} from "./sanitizer.js";
export type {
  AiMermaidDiagramType,
  AiMermaidLayout,
  AiMermaidRenderOptions,
  AiMermaidValidationResult,
  MermaidConfigOverrides,
  MermaidDiagramType,
  MermaidEngineLike,
  MermaidEngineLoader,
  MermaidFitMode,
  MermaidGeometryInput,
  MermaidGeometryLimits,
  MermaidGeometryPlan,
  MermaidLayout,
  MermaidPresetMetadata,
  MermaidRenderOptions,
  MermaidThemePresetSpec,
  MermaidValidationResult,
  MermaidVisualPreset
} from "./types.js";
