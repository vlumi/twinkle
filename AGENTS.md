# Development rules

The same rules as [nebulosa](https://github.com/vlumi/nebulosa) and [tourian](https://github.com/vlumi/tourian), for a TypeScript repository with a dependency-free core. Read [SCOPE.md](SCOPE.md) for what is being built and in which order.

## Rules of the repository

- Never mention where this project came from, any company or product it might be compared to as its origin, or any hiring process, in code, documentation, commit messages or anywhere else in the repository. Technical references to well-known systems and to the literature are fine where they explain a choice.
- `src/core/` has no browser and no framework dependency. The model, the simulator, the floor and the calibration run under Node from the command line and are imported by the page unchanged.
- The line model in JSON is the contract between the core, the floor and the page. Every number on the map comes from the model, a simulation report or a calibrated run, never from the page's own arithmetic.
- The feed is a seam with the fake floor as its first implementation; the second one is an import of a real event log. One implementation behind an interface is a premature interface: write the concrete thing and extract the seam when the second one arrives.
- Simulations are reproducible: every run carries its seed, and a report names the model, the seed and the duration it came from.
- Generated runs and reports are data, never committed; `runs/` is gitignored.
- No secrets, no settings files.

## Commits and pull requests

- Incremental, honest history: each commit is one coherent step that builds and makes sense on its own, one concern per commit.
- Pull requests are sized by concern too: not padded with unrelated changes, not split into fragments that only make sense together. Squash locally *before* pushing.
- Commit messages describe the step, not the process.
- Every concrete chunk of work is a branch and a pull request against `main`, rebased on `main` before pushing. Rewriting and force-pushing an open PR branch to keep its history clean is fine; `main` is never rewritten. The bootstrap is committed directly; everything since goes through a PR.
- Gate a push on `npm run ci`, which is what hosted CI runs: lint, markdown lint, format check, tests, build.

## Comments

- Minimal. A comment only where the code cannot be made to say it; prefer renaming and refactoring over explaining.
- No narration ("increment counter"), no changelog comments, no restating types.

## Code

- Clean and well-structured, but built iteratively: working first, then dedicated cleanup and review rounds. Don't gold-plate mid-feature; do flag debt worth a cleanup pass.
- en-US throughout: code, comments, docs, interface. Domain terms keep their usual English names (takt time, lead time, work in process, changeover); the Japanese originals may appear once in the docs where they explain the term.
- The core is organized by concept (`model`, `sim`, `run`, `floor`, `calibrate`, `validate`, `scenario`, `map`), not by layer.
- The page is React with TypeScript and SVG; it shows models and reports, and hands a run to the core without looking inside it.
- Toolchain: latest stable Node (`.nvmrc`), npm, Vite, Vitest, oxlint, prettier, markdownlint.

## Documentation

- Markdown paragraphs are one line each; the editor wraps. `.markdownlint.jsonc` encodes this.
- When a milestone lands, mark it done in SCOPE.md with the date, and add a capture to `docs/screenshots/` once there is a page to capture.
