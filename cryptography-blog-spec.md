# Personal cryptography writing site: build specification

**Owner:** Dipankar
**Prepared by:** Solution architect and UI/UX designer
**Audience:** The developer building the site
**Status:** v1 spec, ready for development

---

## 0. How to read this document

- Section 1–2: what we're building and why, and what we're deliberately *not* building.
- Section 3: decisions the architect and designer agreed on, with the reasoning. Read this before writing code; most "why is it done this way?" questions are answered there.
- Sections 4–12: the actual requirements: architecture, data, pages, UI, PDF reader, publishing, build, hosting.
- Sections 13–16: quality bars, testing, milestones, open questions.

Requirements are labeled **FR-x** (functional) and **NFR-x** (non-functional) so they can be referenced in issues and PRs. Every section ends with **acceptance criteria**. A feature is done when those pass.

---

## 1. Goal

A minimal personal website where Dipankar publishes his own writing on cryptography: explanations of papers and concepts he has studied, written in his own words, plus short notes. It serves three purposes:

1. **Public profile for PhD applications.** Supervisors and admissions committees should be able to see how he thinks and writes.
2. **Sharing.** Readers can read the writing directly in the browser.
3. **Personal archive.** A single, durable place for his work.

Most writing will be uploaded as **PDFs** (often typeset in LaTeX). Some entries are **short text notes**.

### 1.1 Core requirements from the owner

| # | Requirement |
|---|---|
| R1 | Home page: photo, name, one-line "what I do", with Google Scholar, LinkedIn and GitHub links, in roughly the top 30% of the screen |
| R2 | Middle: list of all posts with title and a short gist; clicking opens the writing |
| R3 | Each post row has an "Open PDF" option on the right, and a "Paper" link when the work is published |
| R4 | Footer: "Made with love by Dipankar" |
| R5 | Clicking a post opens a new page where the PDF is **rendered in the browser** (no download), with **selectable text** |
| R6 | Short notes or messages can also be posted |
| R7 | Only the owner can upload; visitors cannot |
| R8 | No backend, no database, no paid services; everything is static |
| R9 | Custom domain on **.com.np** |
| R10 | Very minimalistic look |
| R11 | Frontend built with **Svelte** |

### 1.2 Non-goals for v1

Comments, likes, view counters, user accounts, newsletters or email subscriptions, search, tag filtering pages, drafts or scheduled posts, multiple authors, a CMS, server-side code of any kind. The data model leaves room for tags and an About page later, but they are not built in v1.

---

## 2. Constraints

- **Static only.** The production site is a set of files served by a static host. No server process, no database, no serverless functions.
- **Zero running cost.** Free tiers only (GitHub, Cloudflare). Domain is the only potential cost.
- **Single author.** Exactly one person publishes. Security design can assume that.
- **Long-lived.** The site should still build and run in 5 years with minimal maintenance. Prefer few, well-known dependencies.

---

## 3. Design discussion: decisions and trade-offs

These are the points the architect (**A**) and designer (**D**) discussed and agreed on.

### D1. How can only the owner upload if there's no backend?

- **A:** A static site can't keep secrets. Any password check in JavaScript can be read and bypassed, so a password-protected upload page is ruled out. The repository *is* the database: publishing means committing files to the GitHub repo, and GitHub's own authentication is the security boundary.
- **D:** The owner still wants a simple upload form, not git commands.
- **Outcome:** An `/admin` page that is publicly reachable but useless without a **GitHub fine-grained personal access token**. The token is scoped to this single repo and is pasted in at use time. The page commits through the GitHub API. Visitors can load the page, but they can't do anything with it. Fallback: the owner can also upload directly on github.com.

### D2. Should the PDF be converted into HTML?

- **A:** Automatic PDF-to-HTML conversion is unreliable for math-heavy LaTeX documents. Equations, columns and ligatures break, and the result would make the writing look worse, which is the opposite of the goal.
- **D:** Readers should still feel they're reading a web page, not a downloaded file.
- **Outcome:** The PDF is **rendered faithfully in the page with pdf.js**, with an invisible **text layer** so text can be selected, copied and found. The post page wraps it in the site's own design: title, date, gist and links. The gist is pre-filled automatically from the PDF's text in the admin form, and the owner can edit it.

### D3. Why not just use `<iframe src="file.pdf">`?

- **D:** It shows each browser's own PDF toolbar, which breaks the minimal look.
- **A:** It's also unreliable on mobile. iOS Safari often shows only the first page, and some Android browsers force a download, which breaks requirement R5.
- **Outcome:** pdf.js everywhere. The raw PDF is still available through "Open PDF".

### D4. Client-side rendering or prerendering?

- **A:** Supervisors will find the site by searching his name. Search engines and link previews (LinkedIn, email) need real HTML.
- **Outcome:** **SvelteKit with `adapter-static`, with every route prerendered at build time.** The post list and post metadata are in the HTML itself. JavaScript adds the PDF reader on top.

### D5. What happens when the owner clicks a post row vs. the "Open PDF" link?

- **D:** The whole row should be clickable, because that's a big, easy target. But the row contains other links, and nested links are invalid HTML.
- **Outcome:** Use the **"stretched link" pattern**. The title link's `::after` pseudo-element covers the whole row, and the "Open PDF" and "Paper" links sit above it with `position: relative; z-index: 1`. Behavior:
  - Clicking the row or title opens `/posts/<slug>` (in-site reader, same tab).
  - "Open PDF" opens the raw PDF in a **new tab** (browser's native viewer, for printing or saving).
  - "Paper" opens the external publication in a **new tab**.

### D6. How should notes look?

- **D:** Notes are short thoughts. Giving each one its own page adds clicks for little content. They should look visibly lighter than posts so they don't compete with the main writing.
- **Outcome:** Notes are shown **in full inline** in the same chronological list, with smaller italic text, no title and no actions. Each note gets an anchor (`/#note-<slug>`) so it can be linked to.

### D7. Where does the gist come from?

- **A:** Extracting text at build time in CI means the owner doesn't see the result until after publishing, and writing the result back to the repo from CI creates commit loops.
- **D:** The owner should see and edit the gist before publishing.
- **Outcome:** Extract it in the **admin page, in the browser, with pdf.js** (already a dependency). The form suggests a title (PDF metadata, or the largest text on page 1) and a gist (the paragraph after "Abstract", or else the first paragraph), and the owner edits both. CI only **validates**; it never writes back.

### D8. PDF caching and replacement

- **A:** If a PDF is replaced under the same file name, CDN and browser caches may serve the old version for a while.
- **Outcome:** File names are **content-addressed**: `<slug>-<first 8 hex chars of SHA-256>.pdf`, computed in the browser with WebCrypto. A changed file gets a new name, so PDFs can be cached for a year with `immutable`.

### D9. Hosting

- **A:** GitHub Pages and Cloudflare Pages are both free and static. Cloudflare Pages wins: the DNS for the .com.np domain will be on Cloudflare anyway, it builds directly from the repo (no separate deploy workflow needed), it supports custom headers (needed for CSP, see D10), and it works with private repos.
- **Caveat:** Cloudflare Pages has a **per-file size limit (25 MiB at time of writing; verify)**. PDFs are capped at 20 MB in the admin form.
- **Outcome:** Cloudflare Pages, with the GitHub repo connected. GitHub Pages is the documented fallback (section 11.4).

### D10. Protecting the token on the admin page

- **A:** The token is only at risk if malicious script runs on our own origin. So: no third-party scripts anywhere on the site (no analytics snippets, no CDN script tags, no external fonts), a strict Content Security Policy, the token kept in `sessionStorage` only (cleared when the tab closes), never logged, and a "Forget token" button.
- **Outcome:** See section 10.4.

### D11. Typography and fonts

- **D:** The PDFs bring their own typography. The site chrome should be quiet and load instantly.
- **Outcome:** A **system font stack**, with no web fonts. Two weights only (400 and 600). See section 7.

### D12. Dark mode

- **D:** Yes for the site chrome, since it's cheap with CSS variables. PDF pages stay white in dark mode. Inverting PDFs breaks diagrams and looks wrong, and a white page on a dark background reads like paper.
- **Outcome:** `prefers-color-scheme` support. No manual toggle in v1.

---

## 4. Architecture

### 4.1 Overview

```mermaid
flowchart LR
  subgraph Private["Private: only the owner"]
    A["/admin page<br/>(token in session)"] -->|GitHub API commit| R[(GitHub repo<br/>PDFs + content/posts.json)]
  end
  R -->|push to main| B["Cloudflare Pages build<br/>validate → SvelteKit prerender"]
  B --> S["Static site on CDN<br/>&lt;domain&gt;.com.np"]
  subgraph Public["Public, read-only"]
    S --> V[Readers]
  end
```

- **Single source of truth:** the Git repository. `content/posts.json` is the index, and `static/pdfs/` holds the files.
- **Publishing:** a commit to `main`, made either by the admin page or by hand.
- **Building:** Cloudflare Pages runs `npm run build`. That validates content first and fails the build on any error, so a broken entry never goes live.
- **Serving:** plain static files with no runtime logic.

### 4.2 Publish flow

```mermaid
sequenceDiagram
  participant O as Owner (admin page)
  participant G as GitHub API
  participant C as Cloudflare Pages
  O->>G: Verify token (GET repo → permissions.push)
  O->>O: Pick PDF → extract title/gist (pdf.js) → SHA-256 → filename
  O->>G: Read latest main ref + content/posts.json
  O->>G: Create blob (PDF), create tree (PDF + updated posts.json)
  O->>G: Create commit, update ref main (fast-forward only)
  G-->>C: Push webhook
  C->>C: validate → build → deploy (about 1 minute)
  O->>O: Show "Published, live in about a minute" + post URL
```

The PDF and the `posts.json` change must land in **one commit**, using the Git Data API (blobs, tree, commit, ref). Two separate commits would trigger two builds and could leave a half-published state.

### 4.3 Read flow

1. Visitor requests `/`: gets prerendered HTML with the header and full post list. Minimal JS.
2. Visitor opens `/posts/<slug>`: gets prerendered HTML with title, date, gist and links. The PDF reader component then lazy-loads pdf.js and its worker, streams the PDF, and renders pages as they scroll into view.

---

## 5. Tech stack

| Layer | Choice | Notes |
|---|---|---|
| Framework | **SvelteKit + Svelte 5** (runes) | `@sveltejs/adapter-static`, `prerender = true` site-wide |
| Language | TypeScript | Strict mode |
| Styling | Plain CSS: global tokens in `app.css` + scoped `<style>` | No Tailwind or UI kit; the design is too small to need one |
| PDF rendering | **pdfjs-dist** (Mozilla pdf.js), v5.x | Loaded only on post pages and admin; see section 8 |
| Note formatting | `markdown-it` (HTML disabled) + **KaTeX** | Rendered at build time; no client JS |
| GitHub API | `@octokit/rest` | Admin page only |
| Hashing | WebCrypto `crypto.subtle.digest('SHA-256')` | Built into browsers |
| Validation | `zod` | Shared schema for the admin form and the build-time validator |
| Hosting | **Cloudflare Pages** | Git integration, `_headers` for CSP and caching |
| DNS | **Cloudflare DNS** | Nameservers registered with the .np registrar |
| Tests | Vitest (unit), Playwright (end-to-end) | Section 14 |
| Lint/format | ESLint + Prettier + `svelte-check` | Run in CI |

No other runtime dependencies without discussing first.

---

## 6. Repository structure and data model

### 6.1 Repository layout

```
/
├── content/
│   ├── posts.json            ← index of all posts and notes (source of truth)
│   └── site.json             ← name, tagline, photo, social links
├── static/
│   ├── pdfs/                 ← <slug>-<hash8>.pdf, never edited in place
│   ├── img/profile.jpg       ← owner photo (square, ≥ 400×400, ≤ 150 KB)
│   ├── favicon.svg
│   ├── robots.txt
│   └── _headers              ← Cloudflare Pages headers (CSP, caching)
├── scripts/
│   └── validate-content.ts   ← runs before every build
├── src/
│   ├── app.html
│   ├── app.css               ← design tokens + base styles
│   ├── lib/
│   │   ├── content.ts        ← loads + types posts.json/site.json (build time)
│   │   ├── schema.ts         ← zod schemas (shared)
│   │   ├── components/
│   │   │   ├── ProfileHeader.svelte
│   │   │   ├── PostRow.svelte
│   │   │   ├── NoteRow.svelte
│   │   │   ├── Footer.svelte
│   │   │   ├── PdfReader.svelte
│   │   │   └── icons/        ← inline SVG icons (Scholar, LinkedIn, GitHub, file, external, heart, rss)
│   │   └── admin/            ← GitHub client, PDF extraction, hashing (admin-only code)
│   └── routes/
│       ├── +layout.ts        ← export const prerender = true; trailingSlash = 'never'
│       ├── +layout.svelte
│       ├── +page.svelte              ← home
│       ├── posts/[slug]/+page.ts     ← entries() from posts.json
│       ├── posts/[slug]/+page.svelte ← post reader page
│       ├── admin/+page.svelte        ← publishing UI (ssr off, noindex)
│       ├── rss.xml/+server.ts        ← prerendered feed
│       ├── sitemap.xml/+server.ts    ← prerendered sitemap
│       └── +error.svelte             ← 404 page
└── package.json
```

### 6.2 `content/site.json`

```json
{
  "name": "Dipankar",
  "tagline": "Notes on cryptography: papers, ideas and things I'm learning",
  "photo": "/img/profile.jpg",
  "siteUrl": "https://<domain>.com.np",
  "links": {
    "scholar": "https://scholar.google.com/citations?user=...",
    "linkedin": "https://www.linkedin.com/in/...",
    "github": "https://github.com/..."
  },
  "footer": "Made with love by Dipankar"
}
```

If a link is missing or empty, its icon is not rendered.

### 6.3 `content/posts.json`

```json
{
  "version": 1,
  "items": [
    {
      "type": "post",
      "slug": "reading-the-ml-kem-standard",
      "title": "Reading the ML-KEM standard",
      "date": "2026-12-10",
      "updated": null,
      "gist": "What Kyber actually does, why lattices are believed to resist quantum attacks, and what changed between the submission and FIPS 203.",
      "pdf": "/pdfs/reading-the-ml-kem-standard-3fa91c0e.pdf",
      "pdfBytes": 812345,
      "pages": 14,
      "paperUrl": null,
      "tags": ["post-quantum"]
    },
    {
      "type": "note",
      "slug": "2026-11-28-nonce-reuse",
      "date": "2026-11-28",
      "text": "Short thought: nonce reuse is still the most common way *good* crypto fails. AES-GCM with a repeated nonce leaks $H$."
    }
  ]
}
```

### 6.4 Validation rules (FR-1)

Enforced in **both** the admin form and `scripts/validate-content.ts` (same zod schema):

| Field | Rule |
|---|---|
| `version` | Must equal `1` |
| `type` | `"post"` or `"note"` |
| `slug` | `^[a-z0-9]+(-[a-z0-9]+)*$`, 3–80 chars, unique across all items |
| `date`, `updated` | ISO `YYYY-MM-DD`; `updated` ≥ `date` or null |
| `title` (post) | 1–140 chars, required |
| `gist` (post) | 1–300 chars, required, plain text |
| `pdf` (post) | Must start with `/pdfs/`, the file must exist in `static/pdfs/`, ≤ 20 MB, and the file must begin with `%PDF-` |
| `pages`, `pdfBytes` | Positive integers (filled in by the admin page) |
| `paperUrl` | null or a valid `https://` URL |
| `tags` | Optional, ≤ 5, each `^[a-z0-9-]{1,30}$` (stored, not displayed in v1) |
| `text` (note) | 1–600 chars; Markdown subset (see 7.6) |

The validator also **warns** (without failing) about PDFs in `static/pdfs/` that no item references (orphans).

**Sort order everywhere:** `date` descending, then `slug` ascending for ties.

**Acceptance criteria**
- Build fails with a clear message naming the item and field when any rule is broken.
- Build fails if two items share a slug.
- An orphaned PDF prints a warning but the build passes.

---

## 7. UI/UX specification

### 7.1 Design principles

1. **The writing is the product.** The chrome stays quiet: one column, generous white space, one accent color.
2. **No decoration.** No gradients, shadows (except the PDF "paper" edge), animations or hero images.
3. **Fast and calm.** Nothing shifts as the page loads. Reserve space for the photo and PDF pages.
4. **Accessible by default.** WCAG 2.2 AA.

### 7.2 Design tokens (`app.css`)

```css
:root {
  /* color: light */
  --bg: #ffffff;
  --text: #1a1a1a;          /* 17.4:1 on bg */
  --text-secondary: #5f5f5f;/* 6.4:1 */
  --text-muted: #737373;    /* 4.7:1, smallest allowed */
  --border: #e8e8e8;
  --row-hover: #f7f7f7;
  --accent: #2b59c3;        /* links, focus; 6.4:1 */
  --reader-bg: #f4f4f4;     /* area behind PDF pages */

  /* type */
  --font: system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans", Ubuntu, sans-serif;
  --font-mono: ui-monospace, "SF Mono", Menlo, Consolas, monospace;
  --fs-name: 1.75rem;   /* 28px */
  --fs-title: 1.125rem; /* 18px post title */
  --fs-body: 1rem;      /* 16px */
  --fs-small: 0.9375rem;/* 15px gist */
  --fs-meta: 0.8125rem; /* 13px dates, labels */
  --lh-tight: 1.3;
  --lh-body: 1.6;

  /* layout */
  --col: 680px;          /* main column */
  --col-reader: 820px;   /* PDF column */
  --space-1: 4px; --space-2: 8px; --space-3: 12px; --space-4: 16px;
  --space-5: 24px; --space-6: 32px; --space-7: 48px; --space-8: 64px;
  --radius: 6px;
}

@media (prefers-color-scheme: dark) {
  :root {
    --bg: #121212;
    --text: #ececec;
    --text-secondary: #a8a8a8;
    --text-muted: #8f8f8f;
    --border: #2a2a2a;
    --row-hover: #1b1b1b;
    --accent: #8aa8ff;
    --reader-bg: #0c0c0c;
  }
}
```

Font weights: **400** (body) and **600** (name, post titles). No others.

### 7.3 Home page `/`

```
┌──────────────────────────────────────────────┐
│                                              │
│                  ( photo )                   │  ← header, min-height 30vh,
│                  Dipankar                    │    content centered vertically
│   Notes on cryptography: papers, ideas…      │
│        [Scholar]  [LinkedIn]  [GitHub]       │
│──────────────────────────────────────────────│  ← 1px border
│ DEC 10, 2026                     [PDF ↗]     │
│ Reading the ML-KEM standard      [Paper ↗]   │  ← post row (whole row clickable)
│ What Kyber actually does, why lattices…      │
│──────────────────────────────────────────────│
│ NOV 28, 2026 · NOTE                          │
│ Short thought: nonce reuse is still…         │  ← note row (italic, full text)
│──────────────────────────────────────────────│
│                     …                        │
│                                              │
│          Made with ♥ by Dipankar             │  ← footer
└──────────────────────────────────────────────┘
```

**Header (`ProfileHeader`)** (FR-2)
- `min-height: 30vh` on viewports ≥ 640px; on mobile, height is based on content with `--space-8` top padding.
- Photo: 112×112 circle (`border-radius: 50%`), `width`/`height` attributes set to avoid layout shift, `alt="Photo of Dipankar"`. Serve 224×224 for high-DPI screens.
- Name: `<h1>`, `--fs-name`, weight 600, `--space-4` below the photo.
- Tagline: `<p>`, `--text-secondary`, max 1–2 lines, `--space-2` below the name.
- Links row: three icon+label links, `--space-5` apart, `--fs-meta`, `--text-secondary`, hover `--text`. Icons are 18px inline SVGs. Brand marks come from Simple Icons (CC0); use the generic `school` icon for Scholar if preferred. Each link has a visible text label: "Scholar", "LinkedIn", "GitHub". They open in a new tab with `rel="noopener me"` (`me` helps identity verification).

**Post list** (FR-3)
- `<main>` with `max-width: var(--col)`, centered, `padding-inline: var(--space-5)`.
- Single `<ol>` (chronological list), items separated by a 1px `--border` line. No cards.
- **Post row (`PostRow`)**: `<article>` inside `<li>`, two columns: content (flexible) and actions (auto width, top-aligned).
  - Meta line: date formatted `Dec 10, 2026` (`<time datetime="2026-12-10">`), `--fs-meta`, `--text-muted`, uppercase via CSS with letter-spacing 0.04em.
  - Title: `<h2><a href="/posts/<slug>">`, `--fs-title`, weight 600, `--text`. Stretched link (D5).
  - Gist: `--fs-small`, `--text-secondary`, clamped to 3 lines (`-webkit-line-clamp: 3` with `line-clamp`).
  - Actions: "PDF" link (file icon + label) to the raw PDF, `target="_blank"`. "Paper" link (external icon + label) only when `paperUrl` is set. `--fs-meta`, `--accent`, stacked vertically with `--space-2` gap.
  - Row padding `--space-5` vertical. Hover: background `--row-hover` and title underline. Transition ≤ 120ms, none if `prefers-reduced-motion`.
- **Note row (`NoteRow`)**: same meta line with " · NOTE" appended. Text in `--fs-small`, italic, `--text-secondary`, full length (no clamp). `id="note-<slug>"`. No stretched link and no actions. Links inside the note text are normal links.
- **Empty state:** "Nothing published yet." in `--text-muted`, centered.
- No pagination in v1. Revisit past ~100 items.

**Footer (`Footer`)** (FR-4)
- Centered, `--fs-meta`, `--text-muted`, `--space-8` above, `--space-6` below.
- Text: "Made with ♥ by Dipankar". The heart is an inline SVG (`role="img" aria-label="love"`) in `--text-muted`, not an emoji, so it looks the same on every platform.
- *Designer suggestion (optional):* a small "RSS" text link after a middle dot. Owner to confirm (section 16).

### 7.4 Post page `/posts/[slug]`

```
┌──────────────────────────────────────────────┐
│ ← All writing                                │  ← back link, top-left
│                                              │
│ DEC 10, 2026 · 14 PAGES                      │
│ Reading the ML-KEM standard                  │  ← h1
│ What Kyber actually does, why lattices…      │  ← full gist (no clamp)
│ [Open PDF ↗]  [Download]  [Paper ↗]          │  ← action row
│──────────────────────────────────────────────│
│ ░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░ │  ← reader area, --reader-bg
│ ░  ┌────────────────────────────────────┐  ░ │
│ ░  │          PDF page 1 (white)        │  ░ │
│ ░  └────────────────────────────────────┘  ░ │
│ ░  ┌────────────────────────────────────┐  ░ │
│ ░  │          PDF page 2                │  ░ │
│ ░  └────────────────────────────────────┘  ░ │
│ ░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░ │
│          Made with ♥ by Dipankar             │
└──────────────────────────────────────────────┘
```

(FR-5)
- Header block uses `--col` width. The reader area is full-bleed `--reader-bg` with pages centered at `max-width: var(--col-reader)`. On mobile, pages are edge-to-edge minus `--space-2`.
- Back link: "← All writing", goes to `/`. Restore the scroll position when coming back (SvelteKit does this by default for client navigation; verify).
- Meta: date, " · N PAGES", and " · UPDATED <date>" if `updated` is set.
- Actions: "Open PDF" (new tab), "Download" (`<a download>` with a friendly file name `<slug>.pdf`), "Paper" (if set). Same style as the home row actions, but laid out horizontally.
- Pages: white, 1px `--border`-like edge (`box-shadow: 0 1px 3px rgb(0 0 0 / .12)` in light; `0 0 0 1px #2a2a2a` in dark), `--space-4` gap.
- **Loading:** before pdf.js is ready, show page-shaped placeholders (white rectangles with the page's aspect ratio, `--border` outline, and a subtle "Loading…" label in the first one). Do not show a spinner.
- **Error:** if the PDF fails to load, show "Couldn't load this PDF." and a prominent "Open PDF directly" link.
- **No JavaScript:** `<noscript>` shows "Open the PDF" as a link.
- Each page canvas has `aria-hidden="true"`; the text layer stays exposed.

### 7.5 Admin page `/admin`

Functional, plain and private. It uses the same tokens but never needs to look polished. It is **not linked** from anywhere, has `<meta name="robots" content="noindex,nofollow">`, is listed in `robots.txt` as `Disallow`, and is excluded from the sitemap. Full behavior is in section 10.

### 7.6 Notes formatting

Notes support a small Markdown subset, rendered at **build time**: paragraphs, `*emphasis*`, `**strong**`, `` `code` ``, links (`[text](https://…)`, opening in the same tab) and inline math `$…$` via KaTeX. Raw HTML is disabled. Ship KaTeX CSS and fonts only if at least one note uses math (or accept the small cost; developer's call, but note it in the PR).

### 7.7 Responsive behavior

| Breakpoint | Behavior |
|---|---|
| ≥ 640px | As drawn above |
| < 640px | Header height based on content; post-row actions move **below** the gist as a horizontal row; reader pages are nearly full width; tap targets ≥ 44×44px |

### 7.8 Accessibility (NFR-1)

- WCAG 2.2 AA contrast. The tokens above already meet it; don't add lighter grays.
- Visible focus ring: `outline: 2px solid var(--accent); outline-offset: 2px` on all interactive elements.
- Logical heading order: `h1` (name, or the post title on post pages), then `h2` (post titles in the list).
- All icon links have text labels; new-tab links include visually hidden text "(opens in new tab)".
- `prefers-reduced-motion` disables all transitions.
- `lang="en"` on `<html>`.

---

## 8. PDF reader component (`PdfReader.svelte`)

This is the most technically demanding part. The behavior below was **verified in a prototype** (Svelte 5.60 + pdfjs-dist 5.5, Chrome). Treat the notes in 8.3 as known pitfalls.

### 8.1 Requirements (FR-6)

| ID | Requirement |
|---|---|
| FR-6.1 | Renders every page of the PDF inline, in order, fitted to the column width |
| FR-6.2 | Pages render **lazily** as they approach the viewport (IntersectionObserver, `rootMargin: 800px 0px`) |
| FR-6.3 | Space for all pages is reserved up front (CSS `aspect-ratio` from page 1's size), so the scrollbar is correct and nothing jumps |
| FR-6.4 | Rendering is sharp on high-DPI screens (canvas scaled by `devicePixelRatio`, see 8.2 for caps) |
| FR-6.5 | **Text layer**: invisible, selectable text placed exactly over each page; copy and paste works; triple-click selects a line |
| FR-6.6 | Text layer stays aligned when the column width changes (window resize, phone rotation) |
| FR-6.7 | Selection highlight uses the accent color at 25% opacity |
| FR-6.8 | pdf.js and its worker load **only** on pages that use the reader (dynamic import in `onMount`), never on the home page |
| FR-6.9 | Loading, error and no-JS states as in 7.4 |
| FR-6.10 | All observers, listeners and the pdf.js document are cleaned up on unmount (navigating away) |

### 8.2 Memory safety for long or large PDFs (NFR-2)

- Cap each canvas at **4096 px** on its longest side and **16.7 million pixels** in total. Reduce the DPR multiplier if needed. Mobile Safari silently fails to draw larger canvases.
- Keep at most **~12 rendered pages** in memory. When a rendered page is more than ~3 screens away from the viewport, release its canvas (set width/height to 0 and remove it) and re-observe the slot so it re-renders when scrolled back. The text layer can stay; it's cheap.
- Cap the DPR multiplier at 2.

### 8.3 Implementation notes from the prototype

1. **pdfjs-dist 5.x API change:** `getDocument(url)` with a bare string throws *"expected either `data`, `range`, or `url` parameter"*. Use `getDocument({ url })`.
2. **Worker:** `import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'` and set `GlobalWorkerOptions.workerSrc = workerUrl`. The worker is about 1.3 MB; make sure it's only fetched on reader pages.
3. **Prerendering:** pdf.js uses browser APIs. Import it dynamically inside `onMount`, never at module top level.
4. **Text layer API:** `new pdfjs.TextLayer({ textContentSource: page.streamTextContent(), container, viewport })` then `.render()`. Pass the CSS-scale viewport (not the DPR-scaled one).
5. **Text layer sizing:** pdf.js sizes the text layer from CSS variables on the page container. Set **all three**, `--scale-factor`, `--user-unit: 1` and `--total-scale-factor`, to the fit scale. Different pdf.js versions read different ones. On resize, update these variables; the text layer rescales without re-rendering.
6. **Text layer CSS:** importing `pdfjs-dist/web/pdf_viewer.css` gives the official `.textLayer` styles, always matched to the installed version, but the file is about 230 KB (about 42 KB gzipped), mostly unused viewer chrome. **Decision for v1:** copy only the `.textLayer` rules into `src/lib/components/pdf-text-layer.css`, record the pdf.js version they came from at the top of the file, and add a test (8.4) that fails if the text layer stops aligning after a pdf.js upgrade.
7. **Selection quality:** append a `<div class="endOfContent">` to each text layer, add the class `selecting` on `pointerdown`, and remove it on document `pointerup`. This is the same trick Firefox's viewer uses so drag-selection doesn't jump.
8. The page container must be `position: relative`; the text layer is positioned absolutely over the canvas.
9. **Ctrl+F limitation:** the browser's find only matches text on pages that have rendered. This is acceptable for v1. Optional v1.1: a small in-reader search using `page.getTextContent()` across all pages.

### 8.4 Acceptance criteria

- A 5-page test PDF shows 5 page slots immediately; only pages near the viewport have canvases.
- Triple-clicking a line selects exactly that line's text (Playwright: `getSelection().toString()` equals the expected string).
- The text layer's bounding box equals the page's bounding box (±1px) at viewport widths 900px and 500px, including after resizing from one to the other.
- A 100-page PDF scrolls end to end on a mid-range phone (or Chrome DevTools throttling: 4× CPU slowdown) without crashing, with ≤ 12 canvases in the DOM at any time.
- The home page's network log contains no pdf.js or worker requests.
- Navigating home → post → home → post does not leak listeners or documents (check the DevTools memory snapshot once).

---

## 9. SEO, metadata and feeds

(FR-7)

- **Every post page** has:
  - `<title>`: `<Post title> · Dipankar`; `<meta name="description">` set to the gist
  - `<link rel="canonical">`
  - Open Graph and Twitter tags: `og:title`, `og:description`, `og:type=article`, `og:url`, `article:published_time`, and `og:image` (a single static site image, `static/img/og.png`, 1200×630, name + tagline, made once by the designer)
  - **Highwire Press citation tags**, which Google Scholar reads to index scholarly PDFs: `citation_title`, `citation_author` ("Dipankar <Surname>", see open questions), `citation_publication_date` (`YYYY/MM/DD`) and `citation_pdf_url` (absolute URL). Scholar inclusion is not guaranteed, but these tags give it the best chance.
  - JSON-LD `ScholarlyArticle` with `headline`, `author`, `datePublished`, `abstract` (the gist) and `encoding` → the PDF URL
- **Home page:** `<title>Dipankar · Cryptography notes</title>`, description set to the tagline, JSON-LD `Person` with `sameAs` set to the Scholar, LinkedIn and GitHub URLs.
- **`/sitemap.xml`:** home + all post pages, with `lastmod` from `updated ?? date`. Excludes `/admin`.
- **`/robots.txt`:** allow all, `Disallow: /admin`, `Sitemap:` line.
- **`/rss.xml`:** RSS 2.0, latest 50 items. Posts link to their post page; notes link to `/#note-<slug>` with the text as the description. `<link rel="alternate" type="application/rss+xml">` in the layout head.

**Acceptance criteria**
- The Lighthouse SEO score is 100 on the home page and a post page.
- Sharing a post URL in LinkedIn's Post Inspector shows the correct title, description and image.
- `rss.xml` and `sitemap.xml` validate (W3C Feed Validator; any sitemap validator).

---

## 10. Publishing: admin page

### 10.1 Token setup (one-time, owner)

Documented in the README for the owner:

1. GitHub → Settings → Developer settings → **Fine-grained personal access tokens** → Generate.
2. Repository access: **only this repository**.
3. Permissions: **Contents: Read and write**. Metadata: Read (automatic). Nothing else.
4. Expiration: 90 days (renew when it expires).
5. Store it in a password manager. It is never committed anywhere.

### 10.2 Admin page states and flow (FR-8)

The route renders client-side only (`export const ssr = false`), with `noindex`.

**State 1: Locked**
- A single password-type input, "GitHub token", plus a "Connect" button.
- On Connect: `GET /repos/{owner}/{repo}` and require `permissions.push === true`. On success, store the token in `sessionStorage` and go to State 2. On failure: "This token can't publish to the repository. Check its permissions." The token is never echoed back or logged.

**State 2: Dashboard**
- Top bar: repo name, a "Forget token" button (clears `sessionStorage` and returns to State 1), and a link to the live site.
- Two tabs: **New post** | **New note**. Below them, a **Manage** list.

**New post form**
1. A PDF drop zone (also a file picker). Reject non-PDFs (check the first bytes are `%PDF-`) and files over 20 MB, with a clear message.
2. On file selection (in the browser, with pdf.js):
   - Read `pages`, and suggest a **title** from PDF metadata `Title`, or else the largest-font text on page 1.
   - Suggest a **gist** from the text after the heading "Abstract" on page 1, or else the first paragraph longer than 100 characters, trimmed to 300 characters at a word boundary.
   - Compute SHA-256 and the filename `<slug>-<hash8>.pdf`.
   - Show a thumbnail of page 1.
3. Fields: **Title*** (prefilled), **Slug*** (auto-generated from the title, editable, uniqueness checked live against the current `posts.json`), **Date*** (default today), **Gist*** (prefilled, with a live character counter /300), **Paper URL** (optional, `https://` only), **Tags** (optional, comma-separated).
4. A **preview** of the home-page row exactly as it will look.
5. **Publish** button, then progress ("Uploading PDF…" → "Saving…" → "Published"), then a success panel with the post URL and the note "Live in about a minute."

**New note form**
- Date* (default today), Text* (Markdown subset, counter /600), live preview, and Publish. The slug is auto-generated: `<date>-<first 4 words>`.

**Manage list**
- All items, newest first, each with **Edit** (metadata only: title, gist, paper URL, tags, date; also "Replace PDF") and **Delete**.
- Delete asks for confirmation by typing the slug. In one commit, it removes the item and its PDF (if no other item references it).
- Replace PDF uploads the new file under its new hash name, updates `pdf`, `pages`, `pdfBytes` and `updated`, and deletes the old file, all in one commit.

### 10.3 Commit mechanics (FR-9)

Every publish, edit or delete is **exactly one commit** on `main`, made with the Git Data API:

1. `GET /repos/{o}/{r}/git/ref/heads/main` → `baseSha`.
2. Read `content/posts.json` at `baseSha`; apply the change in memory; validate with the shared zod schema.
3. Create a blob for the PDF (base64) if needed; create a blob for the new `posts.json` (pretty-printed, 2-space indent, trailing newline).
4. `POST git/trees` with `base_tree` = the base commit's tree, adding or removing paths (a deletion uses `sha: null`).
5. `POST git/commits` with a message such as `publish: <slug>`, `edit: <slug>` or `delete: <slug>`.
6. `PATCH git/refs/heads/main` with `force: false`. If this fails because `main` moved, re-run from step 1 **once**, then report: "The site changed while you were publishing. Reload and try again."

### 10.4 Security requirements (NFR-3)

- No third-party scripts, styles or fonts on any page. Everything is self-hosted.
- Content Security Policy via SvelteKit's `kit.csp` (mode `hash`) for inline scripts, plus `static/_headers`:
  - `default-src 'self'`
  - `connect-src 'self' https://api.github.com` (the GitHub API is needed only on `/admin`; acceptable site-wide)
  - `img-src 'self' data: blob:`
  - `worker-src 'self' blob:`
  - `style-src 'self' 'unsafe-inline'` (Svelte inline styles; revisit if it can be removed)
  - `frame-ancestors 'none'`, `base-uri 'self'`, `form-action 'self'`
- Additional headers: `Referrer-Policy: strict-origin-when-cross-origin`, `X-Content-Type-Options: nosniff`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`.
- The token lives in `sessionStorage` only, never in `localStorage`, cookies, URLs or logs, and it is never sent anywhere except `api.github.com`.
- All PDF metadata and extracted text shown in the admin page is inserted with `textContent` / Svelte text bindings, **never** `{@html}`. Note previews are rendered with the same safe Markdown pipeline (HTML disabled).

### 10.5 Fallback: publishing without the admin page

Documented in the README: upload the PDF to `static/pdfs/` on github.com and add an entry to `content/posts.json` in the same commit using the web editor. The build validator catches mistakes.

**Acceptance criteria (section 10)**
- A visitor without a token cannot change anything. With an invalid or read-only token, Connect fails with the message above.
- Publishing a post creates exactly one commit containing the PDF and the updated `posts.json`, and the post is live after the build.
- Two quick publishes in a row don't lose either entry.
- Closing the tab and reopening `/admin` asks for the token again.
- A PDF whose metadata title contains `<img src=x onerror=alert(1)>` shows as plain text, and no alert fires.

---

## 11. Build, deploy and domain

### 11.1 Scripts (`package.json`)

```json
{
  "scripts": {
    "dev": "vite dev",
    "validate": "tsx scripts/validate-content.ts",
    "build": "npm run validate && vite build",
    "preview": "vite preview",
    "check": "svelte-check && eslint . && prettier --check .",
    "test": "vitest run",
    "test:e2e": "playwright test"
  }
}
```

### 11.2 Cloudflare Pages

- Connect the GitHub repo; production branch is `main`.
- Build command: `npm run build`; output directory: `build`; Node version pinned via `.nvmrc` (current LTS).
- Preview deployments for pull requests are on by default (useful for design changes).
- `static/_headers` caching:
  - `/pdfs/*` → `Cache-Control: public, max-age=31536000, immutable` (safe because of content-addressed names, D8)
  - `/_app/immutable/*` → same (SvelteKit hashed assets)
  - HTML → default (short cache)
- Free-tier build quota is limited (roughly 500 builds per month at time of writing; verify). That's far more than one author needs.

### 11.3 Domain (.com.np)

1. Add the domain to Cloudflare (free plan) **first**, to get the two Cloudflare nameservers.
2. Register `<name>.com.np` through the .np registrar (Mercantile, register.com.np), entering the Cloudflare nameservers. Approval can take a few days. **Check the registrar's current requirements** (they have historically asked for ID documents and require nameservers at application time).
3. When the domain is active, add it as a **Custom domain** in the Cloudflare Pages project (both apex and `www`). Cloudflare creates the DNS records and the HTTPS certificate.
4. Redirect `www` to the apex (or the reverse; pick one) with a Cloudflare redirect rule.
5. Set `siteUrl` in `site.json` to the final canonical URL.

### 11.4 Fallback: GitHub Pages

The same build output works. Use a GitHub Actions workflow (`actions/upload-pages-artifact` + `actions/deploy-pages`) and a `CNAME` file. Limitations: no custom headers (so the CSP has to be a `<meta>` tag, and `frame-ancestors` can't be set), and free accounts need a public repo.

---

## 12. Performance budget (NFR-4)

| Page | Budget |
|---|---|
| Home: total transferred (excluding photo) | ≤ 60 KB gzipped |
| Home: JS | ≤ 30 KB gzipped |
| Profile photo | ≤ 40 KB (WebP or AVIF with JPEG fallback, 224×224) |
| Post page before the PDF | Same as home + reader component |
| pdf.js + worker | Loaded only on post and admin pages |
| Lighthouse (mobile) | Performance ≥ 95 (home), Accessibility 100, Best Practices 100, SEO 100 |
| Cumulative Layout Shift | < 0.05 on all pages |

---

## 13. Browser support

Latest two versions of Chrome, Edge, Firefox and Safari (macOS and iOS), plus Chrome on Android. No IE or legacy Edge.

---

## 14. Testing

**Unit (Vitest)**
- The zod schema accepts valid items and rejects each invalid case in 6.4.
- Slug generation, gist trimming at a word boundary, and filename hashing (known input → known hash).
- Sorting (date desc, slug asc).

**End-to-end (Playwright, against `vite preview`)**
- Home renders the header, all items in order, notes inline; the row click target opens the post; "PDF" and "Paper" open in new tabs.
- Post page: everything in 8.4.
- Admin: Connect with a mocked GitHub API (Playwright route interception): success, failure and read-only cases; the publish flow sends exactly the expected API calls; XSS check from 10.4.
- 404 page for an unknown slug.
- Dark mode screenshot of home and a post page (`colorScheme: 'dark'`).
- Mobile viewport (390×844): actions sit below the gist; tap targets ≥ 44px.

**Fixtures:** `tests/fixtures/` with a 1-page PDF, a 5-page PDF, a 100-page PDF, a PDF with an "Abstract" heading, a PDF with an XSS-style title, and a non-PDF file renamed to `.pdf`.

**CI:** a GitHub Action on pull requests runs `check`, `test`, `build` and `test:e2e`. Cloudflare builds production on merge to `main`.

---

## 15. Milestones

| # | Milestone | Contents | Done when |
|---|---|---|---|
| M1 | Skeleton | SvelteKit + adapter-static, tokens, `site.json`/`posts.json` loading, validator, home page with header, list and footer, 404 | Home matches 7.3 with fixture content; validator tests pass |
| M2 | Reader | Post page and `PdfReader` with text layer, lazy rendering, memory caps | 8.4 passes |
| M3 | Publishing | Admin page: connect, new post, new note, manage (edit, replace, delete), single-commit logic | Section 10 acceptance criteria pass against a throwaway test repo |
| M4 | Discoverability | Meta tags, citation tags, JSON-LD, RSS, sitemap, robots, OG image | Section 9 acceptance criteria pass |
| M5 | Launch | Cloudflare Pages, headers and CSP, domain, README for the owner (token setup, publishing, fallback) | Site live on .com.np over HTTPS; Lighthouse budget met |

Each milestone is a separate pull request with screenshots (light, dark, mobile) for designer review.

---

## 16. Open questions for the owner

1. **Full name** for citation tags and the page title (just "Dipankar" or with surname?).
2. **Tagline:** final wording for the line under the name.
3. **Photo:** provide a square photo, ideally ≥ 400×400.
4. **Profile URLs:** Google Scholar, LinkedIn, GitHub.
5. **Domain:** which name under .com.np?
6. **RSS link in the footer:** yes or no (designer suggests yes, small and subtle).
7. **License** for the writing (for example CC BY 4.0, or "All rights reserved"). If chosen, add one line to the footer and the RSS feed.
8. **Analytics:** none (default), or Cloudflare Web Analytics (privacy-friendly; configured in the dashboard, no script tag needed with Pages). If enabled, update the CSP.
9. **Repo visibility:** private (recommended, as it hides the admin tooling history) or public (shows source openly, which some PhD reviewers like to see on GitHub).

---

## Appendix A: Glossary

- **Prerendering:** generating each page's HTML at build time, so the server only ever sends finished files.
- **Text layer:** transparent HTML text positioned exactly over a rendered PDF page, so it can be selected and searched while you see the canvas image.
- **Fine-grained personal access token:** a GitHub credential limited to specific repositories and permissions, used here as the "admin password".
- **Content-addressed file name:** a file name derived from a hash of the file's contents, so any change produces a new name.
- **Stretched link:** a CSS technique that makes a whole card or row clickable through one link, without nesting links.
