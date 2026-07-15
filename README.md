# Nextgen Dlm Tools

A browser-first file and utility tools website built from the UI screenshot library in the parent workspace.

## What is included

- Responsive homepage, all-tools directory, and nine category hubs.
- 68 configured routes covering 67 distinct tools (Invoice Generator is listed in two categories).
- A consistent file workflow for every upload-based tool: initial upload, selected-file preview, settings, progress, result, and download.
- Working browser processors for common image, PDF, archive, media, text, document, and calculator tasks.
- Backend APIs for text processing, contact validation, health checks, and the public route catalog.
- Blog, article, About, Privacy, Contact, FAQ, custom 404, robots.txt, and XML sitemap.
- Automated build, route, internal-link, API, and sitemap tests.

## Local development

```bash
npm install
npm run dev
```

Then open `http://localhost:3000`.

## Validation

```bash
npm test
npx tsc --noEmit
```

The test suite builds the production worker, renders every configured category and tool route, follows rendered internal links, and exercises the backend APIs.

## Privacy model

File bytes are processed in the active browser tab when supported. Text utilities send only entered text to the application API. Unsupported conversions return a visible error instead of producing a misleading file.
