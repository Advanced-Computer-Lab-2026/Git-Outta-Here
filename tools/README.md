# Project Tools

Maintenance scripts that are meant to be reused. Run them with Node from this folder (`node <script>.mjs`). Paths inside them point at this repository; edit the `REPO` / `ROOT` constants at the top of a script if the project is moved.

| Script | Purpose | Usage |
| :--- | :--- | :--- |
| `gen-client-tree.mjs` | Rebuilds `docs/file_structure/client_structure.md` from the filesystem, keeping the existing descriptions | `node gen-client-tree.mjs --write` (`--missing` lists files without a description) |
| `gen-page-map.mjs` | Rebuilds `docs/frontend/page_map.md` from `client/src/routes/AppRoutes.jsx` and the import graph (needs `@babel/parser`, which the workspace installs) | `node gen-page-map.mjs --write` |
| `gen-api-index.mjs` | Rebuilds `docs/api/endpoint_index.md`, the list of every backend route with its method, path, allowed roles and handler, from `server/server.js` and `server/routes/*.js` | `node gen-api-index.mjs --write` |
| `verifydocs.mjs` | Checks the docs against the filesystem: every client file is in the tree, every route is in the page map, and the docs reference no missing client file | `node verifydocs.mjs` |
| `dead-css.mjs` | Lists (or removes with `--write`) CSS rules whose classes appear in no JS/JSX source | `node dead-css.mjs [--write] [--file <part>] [--verbose]` |
| `domstyles.mjs` + `domcmp.mjs` | Visual-regression safety net for UI refactors: `domstyles` snapshots the computed style of every element on many pages and states; `domcmp` compares two snapshots with a 0.5 px tolerance | `node domstyles.mjs before.json`, change the UI, `node domstyles.mjs after.json`, then `node domcmp.mjs before.json after.json` |
| `lib.mjs` | Shared browser launch and login helper for the two scripts above | imported, not run |

`domstyles.mjs` needs `playwright-core` installed outside the project (it is not a project dependency), a local Chrome (path set in `lib.mjs`), the API on port 5000, the client on port 5173 and a seeded database (`npm run seed`).

The test workbook is built separately by `university-advising-system/testing/tools/build_workbook.py`.
