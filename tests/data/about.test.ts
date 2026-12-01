import { describe, expect, it } from 'vitest';
import { splitAbout } from '../../src/data/about';

describe('splitAbout', () => {
  it('gives the first sentence to the first screen and the rest to the footer', () => {
    const about = ['Soup builds free, open-source tools for AI models on your own computer. It also checks them.', 'Soup is made in Astana.'];
    expect(splitAbout(about)).toEqual({
      thought: 'Soup builds free, open-source tools for AI models on your own computer.',
      rest: ['It also checks them.', 'Soup is made in Astana.'],
    });
  });

  it('takes two sentences when the first is too short to say anything', () => {
    expect(splitAbout(['We make tools. They help small offices keep files in order. More later.']).thought).toBe(
      'We make tools. They help small offices keep files in order.',
    );
  });

  it('leaves nothing for the footer when the first thought is the whole text', () => {
    expect(splitAbout(['One sentence only.'])).toEqual({ thought: 'One sentence only.', rest: [] });
    expect(splitAbout([])).toEqual({ thought: '', rest: [] });
  });
});
