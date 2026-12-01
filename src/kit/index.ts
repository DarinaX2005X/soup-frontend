// The shared kit: pixel pieces and small DOM builders that every screen uses.
// Styles live in src/styles/components.css; the kit page is design/kit.html.
export {
  projectMarkSVG,
  createProjectMark,
  companyMarkSVG,
  emptyMarkSVG,
  markSpec,
  PIGMENTS,
  ACCENT_PIGMENT,
} from './projectMark';
export type { MarkOptions, MarkSpec, Pigment } from './projectMark';
export { pixelNumberSVG } from './pixelDigits';
export { pixelIcon } from './icons';
export type { IconName } from './icons';
export { createStatusChip } from './statusChip';
export type { StatusLike } from './statusChip';
export { createInstallBlock } from './installBlock';
