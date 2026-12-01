// Fills the kit page: one copy of the template per theme, then the generated pieces.
(() => {
  const { Kit, KitData } = window;
  const root = document.getElementById('kit');
  const template = document.getElementById('kit-content');

  const el = (tag, cls, text) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  };
  const html = (markup) => {
    const t = document.createElement('template');
    t.innerHTML = markup;
    return t.content.firstElementChild;
  };

  // WCAG contrast of two rgb() strings.
  const rgb = (s) => s.match(/\d+(\.\d+)?/g).slice(0, 3).map(Number);
  const lum = (c) =>
    c
      .map((v) => {
        v /= 255;
        return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
      })
      .reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  const ratio = (a, b) => {
    const [x, y] = [lum(rgb(a)), lum(rgb(b))].sort((p, q) => q - p);
    return (x + 0.05) / (y + 0.05);
  };
  const hex = (s) => '#' + rgb(s).map((v) => v.toString(16).padStart(2, '0')).join('');

  function card(p, featured) {
    const article = el('article', featured ? 'card card--featured' : 'card');
    const head = el('div', 'card__head');
    if (p.image) {
      const img = el('img', featured ? 'mark-img' : 'mark-img mark--m');
      img.alt = '';
      img.src = p.image;
      img.addEventListener('error', () =>
        img.replaceWith(Kit.createProjectMark(p.id, p.name, { className: featured ? '' : 'mark--m' })),
      );
      head.append(img);
    } else {
      const mark = Kit.createProjectMark(p.id, p.name, { className: featured ? '' : 'mark--m' });
      if (p.status.kind === 'archived') mark.classList.add('mark--muted');
      head.append(mark);
    }
    const titles = el('div', 'card__titles');
    const h = el('h3', 'card__name');
    const a = el('a', 'card__link data', p.name);
    a.href = '#';
    a.dir = 'auto';
    h.append(a);
    const line = el('div', 'status-line');
    line.append(Kit.createStatusChip(p.status));
    if (p.note) line.append(el('span', 'status-note', p.note));
    titles.append(h, line);
    head.append(titles);
    article.append(head);
    if (p.summary) {
      const s = el('p', 'card__summary', p.summary);
      s.dir = 'auto';
      article.append(s);
    }
    if (p.audience) {
      const au = el('p', 'card__audience');
      au.dir = 'auto';
      au.append(el('b', null, 'For '), document.createTextNode(p.audience));
      article.append(au);
    }
    if (p.tags && p.tags.length) {
      const foot = el('div', 'card__foot');
      p.tags.forEach((t) => foot.append(el('span', 'tag', t)));
      article.append(foot);
    }
    return article;
  }

  function fill(scope, theme) {
    scope.querySelector('[data-theme-name]').textContent =
      theme === 'light'
        ? 'Light theme. Every value on this page comes from src/styles/tokens.css.'
        : 'Dark theme: the same components with the dark values.';

    // A span with its own class keeps it and holds the icon; a bare span becomes the icon.
    scope.querySelectorAll('[data-icon]').forEach((n) => {
      const svg = html(Kit.pixelIcon(n.dataset.icon));
      if (n.className) n.append(svg);
      else n.replaceWith(svg);
    });
    scope.querySelectorAll('[data-icon-btn]').forEach((n) => n.append(html(Kit.pixelIcon(n.dataset.iconBtn))));

    // Colour roles with contrast measured on the rendered values.
    const cs = getComputedStyle(scope);
    const canvas = cs.getPropertyValue('--canvas').trim();
    const probe = el('span');
    scope.append(probe);
    const resolve = (name) => {
      probe.style.color = `var(${name})`;
      return getComputedStyle(probe).color;
    };
    const roles = [
      ['--canvas', 'page field'],
      ['--surface', 'cards, controls'],
      ['--surface-hover', 'card on hover'],
      ['--sunk', 'install, tags, fields'],
      ['--line', 'hairlines, card edge'],
      ['--edge-strong', 'field edge, hover edge', '--surface', 3],
      ['--ink', 'main text', '--canvas', 4.5],
      ['--ink-2', 'quiet text', '--surface', 4.5],
      ['--accent', 'main action', null],
      ['--accent-ink', 'links, focus', '--canvas', 4.5],
      ['--on-accent', 'text on accent', '--accent', 4.5],
      ['--accent-wash', 'fact plates'],
      ['--released', 'ready to use', '--released-wash', 3],
      ['--beta', 'in beta', '--beta-wash', 3],
      ['--in-development', 'in development', '--in-development-wash', 3],
      ['--archived', 'archived', '--archived-wash', 3],
    ];
    const swatches = scope.querySelector('[data-swatches]');
    roles.forEach(([name, use, against, min]) => {
      const value = resolve(name);
      const box = el('div', 'kit-swatch');
      const chip = el('i');
      chip.style.background = value;
      box.append(chip, el('span', 't-label t-strong', name.slice(2)), el('span', 't-label t-quiet', `${hex(value)}, ${use}`));
      if (against) {
        const r = ratio(value, resolve(against));
        box.append(el('span', 't-label t-quiet', `${r.toFixed(2)}:1 on ${against.slice(2)} ${r >= min ? 'passes' : 'FAILS'} ${min}:1`));
      }
      swatches.append(box);
    });
    probe.remove();
    void canvas;

    // Buttons in every state.
    const states = scope.querySelector('[data-states]');
    const variants = [
      ['btn btn--primary', 'Get started'],
      ['btn btn--secondary', 'Open docs'],
      ['btn', 'Copy'],
      ['btn btn--quiet', 'All projects'],
    ];
    const stateNames = [
      ['', 'rest'],
      ['is-hover', 'hover'],
      ['is-focus', 'focus'],
      ['is-active', 'pressed'],
      ['disabled', 'disabled'],
    ];
    variants.forEach(([cls, label]) => {
      stateNames.forEach(([state, name]) => {
        const cell = el('div');
        const b = el('button', `${cls} ${state === 'disabled' ? '' : state}`.trim(), label);
        b.type = 'button';
        if (state === 'disabled') b.disabled = true;
        cell.append(el('span', 't-label t-quiet', `${cls.replace('btn btn--', '').replace('btn', 'plain')}, ${name}`), b);
        states.append(cell);
      });
    });
    [['', 'rest'], ['is-hover', 'hover'], ['is-focus', 'focus']].forEach(([state, name]) => {
      const cell = el('div');
      const b = el('button', `btn btn--secondary btn--icon ${state}`.trim());
      b.type = 'button';
      b.setAttribute('aria-label', 'Copy');
      b.append(html(Kit.pixelIcon('copy')));
      cell.append(el('span', 't-label t-quiet', `icon, ${name}`), b);
      states.append(cell);
    });
    // The theme switch: one button showing the theme in use, and its open menu.
    {
      const cell = el('div');
      cell.style.minHeight = '210px';
      const host = el('div', 'menu-host');
      const b = el('button', 'btn btn--secondary btn--icon');
      b.type = 'button';
      b.setAttribute('aria-label', 'Colour theme: Same as system');
      b.setAttribute('aria-haspopup', 'menu');
      b.setAttribute('aria-expanded', 'true');
      b.append(html(Kit.pixelIcon('auto')));
      const menu = el('div', 'px menu');
      menu.setAttribute('role', 'menu');
      menu.setAttribute('aria-label', 'Colour theme');
      menu.style.insetInlineEnd = 'auto';
      menu.style.insetInlineStart = '0';
      [['system', 'auto', 'Same as system'], ['light', 'sun', 'Light'], ['dark', 'moon', 'Dark']].forEach(([v, icon, text], i) => {
        const item = el('button', `px menu__item${i === 1 ? ' is-hover' : ''}`);
        item.type = 'button';
        item.setAttribute('role', 'menuitemradio');
        item.setAttribute('aria-checked', String(v === 'system'));
        item.tabIndex = -1;
        item.append(html(Kit.pixelIcon(icon)), el('span', 'menu__label', text), html(Kit.pixelIcon('check', 'icon menu__check')));
        menu.append(item);
      });
      host.append(b, menu);
      cell.append(el('span', 't-label t-quiet', 'theme, open'), host);
      states.append(cell);
    }
    [['', 'rest'], ['is-hover', 'hover'], ['is-focus', 'focus']].forEach(([state, name]) => {
      const cell = el('div');
      const a = el('a', `link ${state}`.trim(), 'CLI reference');
      a.href = '#';
      cell.append(el('span', 't-label t-quiet', `link, ${name}`), a);
      states.append(cell);
    });

    // Status for every value.
    const statuses = scope.querySelector('[data-statuses]');
    [
      [{ kind: 'released', label: 'Ready to use' }, 'Version 0.78.0'],
      [{ kind: 'beta', label: 'In beta' }, 'Linux pilot'],
      [{ kind: 'in_development', label: 'In development' }, 'In final testing, not on sale yet'],
      [{ kind: 'archived', label: 'Archived' }, ''],
      [{ kind: 'other', label: 'sunset_2027' }, ''],
      [{ kind: 'other', label: 'deprecated_and_replaced_by_the_next_major_version_of_this_project' }, 'Shown as given'],
    ].forEach(([status, note]) => {
      const line = el('div', 'status-line');
      line.append(Kit.createStatusChip(status));
      if (note) line.append(el('span', 'status-note', note));
      statuses.append(line);
    });

    // Marks.
    const sizes = scope.querySelector('[data-mark-sizes]');
    ['mark--s', 'mark--m', '', 'mark--xl'].forEach((cls) => {
      const host = el('span', 'mark-host');
      host.append(Kit.createProjectMark('soup-cli', 'Soup CLI', { className: cls }));
      sizes.append(host);
    });
    const muted = el('span', 'mark-host');
    const mm = Kit.createProjectMark('acme-07', 'Acme Cache 7');
    mm.classList.add('mark--muted');
    muted.append(mm);
    sizes.append(muted);
    ['Soup', 'Acme Labs'].forEach((company) => {
      const host = el('span', 'mark-host');
      host.title = `Company mark: ${company}`;
      host.append(html(Kit.companyMarkSVG(company)));
      sizes.append(host);
    });
    const img = el('img', 'mark-img');
    img.alt = '';
    img.src = '../public/images/soup-wall-mark.svg';
    sizes.append(img);

    const marks = scope.querySelector('[data-marks]');
    KitData.markIds.forEach(([id, name]) => {
      const f = el('figure', 'mark-host');
      f.append(Kit.createProjectMark(id, name, { className: 'mark--m' }), el('figcaption', 't-label t-quiet data', id));
      marks.append(f);
    });

    // Cards.
    const cards = scope.querySelector('[data-cards]');
    cards.append(card(KitData.featured, true));
    KitData.compact.forEach((p) => cards.append(card(p, false)));

    // Install blocks.
    const installs = scope.querySelector('[data-installs]');
    installs.append(Kit.createInstallBlock(KitData.featured.install));
    installs.append(Kit.createInstallBlock('pip install acme-02'));
    installs.append(
      Kit.createInstallBlock(
        'docker run --rm -it -v "$PWD:/work" ghcr.io/example/very-long-image-name-without-any-spaces:2026.11.28-nightly-build',
      ),
    );

    // Numbers.
    const sample = scope.querySelector('[data-pixnum-sample]');
    sample.append(html(Kit.pixelNumberSVG(12, { className: 'is-entering' })), document.createTextNode(' of 40 ready to use today'));
    const small = scope.querySelector('[data-pixnum-small]');
    small.append(html(Kit.pixelNumberSVG(3)), document.createTextNode(' in beta, '), html(Kit.pixelNumberSVG(1)), document.createTextNode(' in development'));
    const facts = scope.querySelector('[data-facts]');
    const factsLarge = scope.querySelector('[data-facts-large]');
    const fact = (h) => {
      const li = el('li', 'fact');
      li.append(el('span', 'fact__value data', h.value), el('span', 'fact__label data', h.label));
      return li;
    };
    KitData.featured.highlights.forEach((h) => facts.append(fact(h)));
    [
      { value: '3.32 GB', label: 'peak video memory to fine-tune an 8B model' },
      { value: '119.6 tok/s', label: 'training speed in that run' },
    ].forEach((h) => factsLarge.append(fact(h)));

    scope.querySelectorAll('[data-empty-mark]').forEach((n, i) => {
      n.replaceWith(html(Kit.statePictureSVG(i === 0 ? 'no-results' : 'not-found')));
    });

    // First screen: the living field behind centred text; the name assembles once.
    const company = theme === 'light'
      ? { name: 'Soup', tagline: 'Open-source tools to teach, check, run and protect AI models on your own hardware.', about: 'Soup builds free, open-source tools for working with AI models on your own computer.' }
      : { name: 'Acme Labs', tagline: 'Graph stream token query fast file serve cloud secure.', about: 'Secure agent memory file edge fast review export layer token model agent team.' };
    scope.querySelector('[data-hero-name]').textContent = company.name;
    scope.querySelector('[data-hero-tagline]').textContent = company.tagline;
    scope.querySelector('[data-hero-about]').textContent = company.about;
    scope.querySelector('[data-footer-name]').textContent = company.name;
    scope.querySelectorAll('[data-field-host]').forEach((host) => Kit.startPixelField(host, { scope }));
    Kit.attachPixelName(scope.querySelector('[data-hero-name]'), { variant: 'hero', fit: Kit.heroFit });

    // Names of every length and script, as the first screen would set them.
    const names = scope.querySelector('[data-names]');
    [
      ['short', 'Soup'],
      ['two words', 'Acme Labs'],
      ['long, 58 characters', 'Northwind Applied Research and Development Cooperative Ltd'],
      ['right to left', 'مختبرات أكمي للبحث'],
      ['CJK', 'スープ研究所'],
      ['Kazakh', 'Сорпа зертханасы'],
    ].forEach(([label, name]) => {
      const box = el('div');
      const h = el('p', 'hero-name', name);
      h.dir = 'auto';
      box.append(el('span', 't-label t-quiet', label), h);
      names.append(box);
      Kit.attachPixelName(h, { variant: 'hero', fit: Kit.heroFit });
    });

    // Link tiles: the icon follows the address, then the kind.
    const tiles = scope.querySelector('[data-link-tiles]');
    const compact = scope.querySelector('[data-link-tiles-compact]');
    const tile = (label, href, kind, note) => {
      const li = el('li');
      const a = el('a', null, label);
      a.href = href;
      li.append(Kit.linkTile(a, { kind, note }));
      return li;
    };
    [
      ['Get started', 'https://trysoup.dev/docs/getting-started', 'site', 'Website'],
      ['CLI reference', 'https://trysoup.dev/docs/cli-reference', 'docs', 'Documentation'],
      ['GitHub', 'https://github.com/MakazhanAlpamys/Soup', 'github', 'Source code'],
      ['PyPI', 'https://pypi.org/project/soup-cli/', 'download', 'Download'],
      ['Paper', 'https://trysoup.dev/docs/paper', 'paper', 'Paper'],
      ['8B run on video', 'https://youtu.be/T1LCErE943E', 'video', 'Video'],
      ['Product Hunt', 'https://www.producthunt.com/products/soup-cli', 'social', 'Social media'],
      ['Mirror of the release notes with a very long name that has to wrap', 'https://example.com/o', 'mirror', null],
    ].forEach(([l, h, k, n]) => tiles.append(tile(l, h, k, n)));
    [
      ['team@trysoup.dev', 'mailto:team@trysoup.dev', null, 'Email'],
      ['GitHub', 'https://github.com/MakazhanAlpamys/Soup', 'github', 'Source code'],
      ['Discord', 'https://discord.gg/dgd2pJcjwP', 'community', 'Community'],
      ['Telegram', 'https://t.me/souptasters', 'community', 'Community'],
      ['YouTube', 'https://www.youtube.com/@SoupCLI', 'video', 'Video'],
      ['LinkedIn', 'https://www.linkedin.com/company/trysoup', 'social', 'Social media'],
      ['X', 'https://x.com/trysoup_dev', 'social', 'Social media'],
      ['Forum', 'https://example.com/community', 'community', 'Community'],
    ].forEach(([l, h, k, n]) => compact.append(tile(l, h, k, n)));

    // A group of projects with its state picture large in the field beside it.
    const head = scope.querySelector('[data-group-head]');
    head.append(html(Kit.statePictureSVG('beta')));
    const ht = el('div', 'stack');
    ht.style.gap = 'var(--s-1)';
    ht.append(el('h3', 't-heading', 'In beta'), el('p', 't-label t-quiet', '2 projects'), el('p', 't-body t-quiet', 'You can try them already, but they are still being tested and may change.'));
    head.append(ht);
    const gcards = scope.querySelector('[data-group-cards]');
    KitData.compact.slice(0, 3).forEach((p) => gcards.append(card(p, false)));

    const pics = scope.querySelector('[data-pics]');
    [
      ['released', 'Ready to use'],
      ['beta', 'In beta'],
      ['in_development', 'In development'],
      ['archived', 'Archived'],
      ['other', 'Unknown status'],
      ['no-results', 'No matches'],
      ['not-found', 'No such page'],
    ].forEach(([kind, label]) => {
      const f = el('figure');
      f.append(html(Kit.statePictureSVG(kind, { className: 'pic--l' })), el('figcaption', 't-label t-quiet', label));
      pics.append(f);
    });

    const footerSlot = scope.querySelector('[data-footer-scene]');
    footerSlot.replaceWith(
      Kit.createFooterScene({
        companyName: company.name,
        walkers: KitData.markIds.slice(0, 7).map(([id, name]) => ({ id, name })),
        listenOn: scope.querySelector('.kit-footer'),
      }),
    );


    const icons = scope.querySelector('[data-icons]');
    ['copy', 'check', 'search', 'external', 'back', 'close', 'sun', 'moon', 'auto'].forEach((name) => {
      icons.append(html(Kit.pixelIcon(name, 'icon icon--l')));
      icons.append(html(Kit.pixelIcon(name)));
    });
  }

  ['light', 'dark'].forEach((theme) => {
    const scope = el('div', 'kit-theme');
    scope.dataset.theme = theme;
    scope.append(template.content.cloneNode(true));
    root.append(scope);
    fill(scope, theme);
  });
  Kit.startPointerLight();
  // A card shown as the pointer leaves it lit, for the still picture of this page.
  document.querySelectorAll('.kit-theme').forEach((scope) => {
    const c = scope.querySelector('[data-cards] .card:not(.card--featured)');
    if (!c) return;
    c.style.setProperty('--px-x', '120px');
    c.style.setProperty('--px-y', '90px');
    c.setAttribute('data-lit', '');
  });
})();
