/**
 * The about text split between the first screen and the footer, so the two never say the
 * same thing twice: the first thought (its first sentence, or two when the first is too
 * short to say anything) opens the site, and the rest of the text is read in the footer.
 * Without sentence segmentation the whole first paragraph is the thought.
 */
const cache = new WeakMap<string[], { thought: string; rest: string[] }>();

export function splitAbout(about: string[]): { thought: string; rest: string[] } {
  let result = cache.get(about);
  if (!result) cache.set(about, (result = split(about)));
  return result;
}

// Text in scripts whose sentences end without a space after the stop (Chinese, Japanese,
// Thai…) needs the browser's sentence segmenter; for the rest a plain rule is the same and
// far cheaper to start on a slow phone.
const NEEDS_SEGMENTER = /[฀-໿က-႟ក-៿　-鿿가-힯豈-﫿＀-￯]/;

function sentencesOf(text: string): Array<{ segment: string; index: number }> | null {
  if (!NEEDS_SEGMENTER.test(text)) {
    // A sentence ends at . ! ? or … (and closing quotes or brackets) followed by a space and
    // not by a small letter ("e.g. this" goes on).
    const out: Array<{ segment: string; index: number }> = [];
    const re = /[^]*?(?:[.!?…؟۔]+["'”’)\]]*(?:\s+(?!\p{Ll})|$)|$)/gu;
    let at = 0;
    while (at < text.length) {
      re.lastIndex = at;
      const m = re.exec(text);
      if (!m || m[0].length === 0) {
        out.push({ segment: text.slice(at), index: at });
        break;
      }
      out.push({ segment: m[0], index: at });
      at += m[0].length;
    }
    return out;
  }
  if (typeof Intl.Segmenter !== 'function') return null;
  return [...new Intl.Segmenter(undefined, { granularity: 'sentence' }).segment(text)];
}

function split(about: string[]): { thought: string; rest: string[] } {
  const first = about[0] ?? '';
  if (!first) return { thought: '', rest: [] };
  const all = sentencesOf(first);
  if (!all) return { thought: first, rest: about.slice(1) };

  const sentences = all.filter((s) => s.segment.trim());
  if (sentences.length === 0) return { thought: first, rest: about.slice(1) };
  const take = sentences[0].segment.trim().length < 60 && sentences.length > 1 ? 2 : 1;
  const end = sentences[take - 1].index + sentences[take - 1].segment.length;
  const thought = first.slice(0, end).trim();
  const left = first.slice(end).trim();
  return { thought, rest: [...(left ? [left] : []), ...about.slice(1)] };
}
