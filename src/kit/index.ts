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
export { startPixelField } from './pixelField';
export type { PixelField, PixelFieldOptions } from './pixelField';
// Kept until the first screen switches to attachPixelName; then removed with its file.
export { revealText } from './revealText';
export type { RevealOptions } from './revealText';
export { attachPixelName, createPixelWordmark, fitName, heroFit } from './pixelName';
export type { PixelName, PixelNameOptions, FitOptions } from './pixelName';
export { startPointerLight } from './pointerLight';
export type { PointerLight } from './pointerLight';
export { linkIconName, linkIconSVG, linkTile } from './linkIcons';
export type { LinkIconName, LinkTileOptions } from './linkIcons';
export { statePictureSVG, statePictureRows } from './statePictures';
export type { PictureKind, PictureOptions } from './statePictures';
export { pixelBurst } from './pixelBurst';
export type { BurstOptions } from './pixelBurst';
export { createFooterScene } from './footerScene';
export type { FooterSceneOptions } from './footerScene';
