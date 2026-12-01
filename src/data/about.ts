/**
 * The about text split between the first screen and the footer, so the two never say the
 * same thing twice: the first thought (its first sentence, or two when the first is too
 * short to say anything) opens the site, and the rest of the text is read in the footer.
 * Without sentence segmentation the whole first paragraph is the thought.
 */
export function splitAbout(about: string[]): { thought: string; rest: string[] } {
  const first = about[0] ?? '';
  if (!first) return { thought: '', rest: [] };
  if (typeof Intl.Segmenter !== 'function') return { thought: first, rest: about.slice(1) };

  const sentences = [...new Intl.Segmenter(undefined, { granularity: 'sentence' }).segment(first)].filter((s) => s.segment.trim());
  if (sentences.length === 0) return { thought: first, rest: about.slice(1) };
  const take = sentences[0].segment.trim().length < 60 && sentences.length > 1 ? 2 : 1;
  const end = sentences[take - 1].index + sentences[take - 1].segment.length;
  const thought = first.slice(0, end).trim();
  const left = first.slice(end).trim();
  return { thought, rest: [...(left ? [left] : []), ...about.slice(1)] };
}
