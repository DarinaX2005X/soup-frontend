# The new trysoup.dev

A site that presents a company and every one of its projects so that a person outside IT understands them. Every text about the company and the projects comes from `site.json`; the code holds only interface words. Built with TypeScript and Vite, without a framework.

Live copy: https://soup-frontend-eta.vercel.app

## Build

You need Node.js 22 (I build with 22.13) and npm.

```sh
npm ci && npm run build
```

`npm run build` checks the types and writes the static site to `dist/`, with `index.html` at its root. To get the release archive, run `npm run zip` instead: it builds `dist/` and packs it into `dist.zip` with `index.html` at the root of the archive, without a parent folder.

The site reads `./site.json` next to `index.html` and uses hash routes (`#/` and `#/projects/<id>`), so any static file server works without rewrites. To serve `dist/` locally the way the jury does: `npm run serve`, then open http://127.0.0.1:8000/. For development: `npm run dev`.

## Notes

**Who I designed for.** A person outside IT seeing the site for the first time. In ten seconds they know what the company does; after one scroll, what each project does, for whom, and whether it works today. The layout holds any `site.json`, from one project to forty.

**Main decisions.**

- From the current trysoup.dev I kept the giant pixel name that scatters under the cursor: it suits Soup's style, so the first screen and the footer are built around it. I left out scenes that play on scroll: they slow scrolling and interrupt reading.
- The first screen is only about the company: name, tagline and the opening of the about text.
- Projects are grouped by readiness, starting with what you can use today. Each group explains its status in one plain sentence; every card shows the summary and audience without a click. Ready projects get larger cards; archived ones shrink to rows.
- Each project gets a pixel mark built from its id and name: forty unfamiliar projects stay easy to tell apart, and none leaves an empty box.
- The theme changes in a pixel wave. Between pages it looked worse than I wanted and cost too much, so I removed it.

**What I would change next.** The data has no logo field, so the header mark is built from the company name; once a logo appears in the data, I would use it. I would also translate the interface words.

**What I used AI tools for.** I built the site with Claude Code agents under my direction. I made the design decisions, reviewed the screens and decided what to fix; the agents wrote most of the code and checked every build across eight data sets, three browsers, four widths and both themes, again after each fix.

The font is Geist under the SIL Open Font License; its license file ships in `dist/fonts/`.
