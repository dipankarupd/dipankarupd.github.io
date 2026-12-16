# Dipankar's writing

A small static website for writing about cryptography. Every post is a PDF, shown in the browser.
There is no server and no database: this repository holds everything, and publishing means making a
commit.

The full specification is in [cryptography-blog-spec.md](cryptography-blog-spec.md).

## Run it on your computer

You need [Node.js](https://nodejs.org) 22.17 or newer.

```sh
npm install
npm run dev        # http://localhost:5173
```

## Changing the profile

The name, tagline, links and license line are in `content/site.json`. An empty link (`""`) hides its icon.

To change the photo, replace `static/img/profile.jpg` with a square one of at least 400×400. After
changing the name or tagline, also update the picture shown when a page is shared: run
`npx playwright install chromium` once and then `npm run og`.

## Publishing

### Create a token (once, then every 90 days)

The admin page uses a GitHub token as its password.

1. On GitHub, go to Settings → Developer settings → Fine-grained personal access tokens → Generate
   new token.
2. Repository access: **Only select repositories**, and choose only this one.
3. Permissions: **Contents: Read and write**. Leave everything else alone.
4. Expiration: 90 days.
5. Copy the token. Never put it in a file in this repository.

### Publish from the admin page

Go to `/admin` on the site and paste the token. Choose a PDF, check the suggested title and gist, and
press Publish. The page tells you when the post is online, usually after a minute or two. You can also edit or delete posts there, and
replace a PDF.

Let the browser save the token when it offers to. It then fills it in the next time, like any
password. The page itself forgets the token when you close the tab.

### Publish without the admin page

1. Name the PDF `<slug>-<something unique>.pdf`, for example `my-post-v1.pdf`. Never reuse a name for
   a different file, because browsers keep PDFs for a year.
2. On github.com, upload it to `static/pdfs/`.
3. Add an entry at the top of `items` in `content/posts.json`:

   ```json
   {
   	"slug": "my-post",
   	"title": "My post",
   	"date": "2026-12-10",
   	"gist": "One or two sentences, at most 300 characters.",
   	"pdf": "/pdfs/my-post-v1.pdf",
   	"pdfBytes": 812345,
   	"pages": 14
   }
   ```

   Optional: `"updated"`, `"paperUrl"` and `"tags"`.

If something is wrong, the build stops with a message that names the entry and the field, and the
site stays as it was. To keep the site from being built with only half of the change, upload the PDF
first and add the entry second.

## Hosting on GitHub Pages

The site is at <https://dipankarupd.github.io>.

`.github/workflows/deploy.yml` builds and publishes it for every commit on `main`, including the ones
made by `/admin`. Progress is under Actions on GitHub. The repository has to stay public, because free
accounts cannot use GitHub Pages with private ones.

To use your own domain later, enter it under Settings → Pages → Custom domain, follow GitHub's
instructions for the DNS records, and change `siteUrl` in `content/site.json`.

Do not publish other projects under `dipankarupd.github.io/<project>` that run code you do not trust.
Browsers treat them as the same site as `/admin`.

### Moving to Cloudflare Pages

Cloudflare Pages also works: connect the repository, with `npm run build` as the build command and
`build` as the output directory, and change `siteUrl`. It applies `static/_headers`, which GitHub
Pages ignores. That adds protection against being framed by other sites and keeps PDFs cached for a
year instead of ten minutes.

## For developers

| Command            | What it does                                                      |
| ------------------ | ----------------------------------------------------------------- |
| `npm run dev`      | Development server                                                |
| `npm run build`    | Checks the content, then builds the site into `build/`            |
| `npm run preview`  | Serves `build/` locally                                           |
| `npm run check`    | Types, lint and formatting                                        |
| `npm test`         | Unit tests                                                        |
| `npm run test:e2e` | Browser tests. First run `npx playwright install chromium webkit` |
| `npm run format`   | Formats the code                                                  |

The browser tests build a separate site from `tests/fixtures/`, so they do not depend on what is
published. They use a fake GitHub and never contact the real one.

### Where this differs from the specification

- **No notes.** The owner decided that every post is a PDF, so `posts.json` has no `type` field, and
  markdown-it and KaTeX are not used.
- **GitHub Pages** instead of Cloudflare Pages.
- **SvelteKit 3** is used, so the settings are in `vite.config.ts` and `$lib` is written `#lib`.
- **pdf.js stays at 5.5.207.** Versions 5.6.83 up to 6.2.108 can run code hidden in a PDF
  ([GHSA-hq66-cqwq-w95j](https://github.com/advisories/GHSA-hq66-cqwq-w95j)). To upgrade, go to
  6.2.108 or newer, compare `src/lib/components/pdf-text-layer.css` with the new version's rules, and
  run the browser tests.
- **Light and dark mode are chosen with a button,** and light is the default. The system setting is
  not used. `static/theme.js` does this.
- **The home page loads no JavaScript except `theme.js`.** SvelteKit's own code is larger than the
  30 KB budget, and nothing else on that page needs it.
- **The CSP is split in two.** `default-src` and `script-src` are in each page's `<meta>` tag, because
  they contain hashes that differ between pages. `static/_headers` has the rest. Adding `script-src`
  or `default-src` to the header would stop the PDF reader from working.
- **Connecting on the admin page also stores an empty, unused blob** in the repository. GitHub can
  report that the _person_ may write even when the _token_ may not, and this is how the page tells.
- **`robots.txt` is generated**, so that it always uses the address in `site.json`.
- **`site.json` has extra fields:** `license` and `repo`.
