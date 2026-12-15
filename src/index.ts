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
export { buildMermaidConfig, listMermaidPresets, MERMAID_FONT_FAMILY, registerMermaidPreset } from "./themes.js";
export {
  detectMermaidDiagramType,
  ELK_COMPATIBLE_TYPES,
  MAX_MERMAID_SOURCE_CHARS,
  resolveMermaidLayout,
  validateMermaidSource
} from "./validator.js";
export type {
  AiMermaidDiagramType,
  AiMermaidLayout,
  AiMermaidRenderOptions,
  AiMermaidValidationResult,
  MermaidDiagramType,
  MermaidEngineLike,
  MermaidEngineLoader,
  MermaidLayout,
  MermaidRenderOptions,
  MermaidThemePresetSpec,
  MermaidValidationResult,
  MermaidVisualPreset
} from "./types.js";
