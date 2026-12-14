## 0.2.2 (2026-12-14)

### 🚀 Features

- **scaffold:** type-check Python projects with ty instead of pyright ([c2a8186](https://github.com/ayunaoss/ayuna-nxtools/commit/c2a8186))

### ❤️ Thank You

- Ayuna OSS
- Claude Opus 5.5

## 0.2.1 (2026-12-14)

### 🩹 Fixes

- **scaffold:** make the typegen Makefile work in consumer workspaces: scaffold with `@ayunaio/scaffold`, pass `--license` to the libraries it creates, format generated code, pin `oapi-codegen` ([af389ee](https://github.com/ayunaoss/ayuna-nxtools/commit/af389ee))
- **scaffold:** typegen: pin `datamodel-code-generator`, use the installed `tsp` and `orval`, export the models and zod schemas from the TypeScript library, remove stale models, keep the steps in order under `make -j`; support kebab-case namespaces; use the author options in `package.json` ([8e76ce6](https://github.com/ayunaoss/ayuna-nxtools/commit/8e76ce6))
- **scaffold:** write author names, emails and summaries verbatim (no HTML escaping such as `&amp;`), escaped for each file's syntax; write the canonical SPDX license to `package.json` (`mit` -> `MIT`), accept deprecated SPDX identifiers, warn when a license cannot go into `pyproject.toml`; name new Go projects by their folder name (`--name CoreLib` gives project `core-lib`; existing projects keep their names) ([8e76ce6](https://github.com/ayunaoss/ayuna-nxtools/commit/8e76ce6))
- **scaffold:** bufgen's TypeScript package emits JavaScript, not only declarations, so apps can use it at runtime; py-lib packages ship a `py.typed` marker; `pyproject.toml` updates keep long arrays one item per line ([0e253ce](https://github.com/ayunaoss/ayuna-nxtools/commit/0e253ce))
- **scaffold:** write user text on one line with control characters folded into spaces; reject invalid Go module path prefixes and typegen namespaces such as `1ns` or `ns-`; each typegen `generate-*` target works on its own ([0448823](https://github.com/ayunaoss/ayuna-nxtools/commit/0448823))

### ❤️ Thank You

- Ayuna OSS
- Claude Opus 5.5

## 0.2.0 (2026-12-14)

### 🚀 Features

- **scaffold:** new `projects-sync` executor: registers missing projects in go.work, pyproject.toml and pnpm-workspace.yaml without installing or building
- **scaffold:** `--license` option (SPDX, default `MIT`) for `ts-lib`, `ts-app`, `typegen`, `py-lib` and `py-app`; the root `LICENSE` is copied into published projects whose license matches the root `package.json`
- **scaffold:** `workspace-sync` and `workspace-purge` prepare bufgen code generation (`buf dep update` when `buf.lock` is missing, `buf generate`, `go mod tidy`)
- **scaffold:** Python projects get `lint`, `typecheck` and `test` targets; TypeScript, typegen and Python projects ship a sample test

### 🩹 Fixes

- **scaffold:** make generated projects pass lint, test, build and typecheck ([620bda0](https://github.com/ayunaoss/ayuna-nxtools/commit/620bda0))
- **scaffold:** make generated typegen pass typecheck and test ([32101f6](https://github.com/ayunaoss/ayuna-nxtools/commit/32101f6))
- **scaffold:** keep Go package names that are already valid identifiers ([f712122](https://github.com/ayunaoss/ayuna-nxtools/commit/f712122))
- **scaffold:** address review findings ([24bf81f](https://github.com/ayunaoss/ayuna-nxtools/commit/24bf81f))
- **scaffold:** make workspace-sync prepare bufgen code generation ([326ea22](https://github.com/ayunaoss/ayuna-nxtools/commit/326ea22))
- **scaffold:** make the workspace-sync bufgen step safe to fail ([d4d4d56](https://github.com/ayunaoss/ayuna-nxtools/commit/d4d4d56))

### ❤️ Thank You

- Ayuna OSS
- Claude Opus 5.5

## 0.1.9 (2026-10-04)

### 🚀 Features

- Added typegen generator ([ef698ab](https://github.com/ayunaoss/ayuna-nxtools/commit/ef698ab))

### 🩹 Fixes

- typegen issues with Makefile ([3c4a509](https://github.com/ayunaoss/ayuna-nxtools/commit/3c4a509))
- Golang fix for non-referenced model generation ([4ed3dda](https://github.com/ayunaoss/ayuna-nxtools/commit/4ed3dda))
- Fixes for running build command for typegen projects ([e51a5b8](https://github.com/ayunaoss/ayuna-nxtools/commit/e51a5b8))
- Makefile fix in typegen ([6e0b7bf](https://github.com/ayunaoss/ayuna-nxtools/commit/6e0b7bf))
- Updated README and removed vcs from biome config for projects ([d188937](https://github.com/ayunaoss/ayuna-nxtools/commit/d188937))

### ❤️ Thank You

- Ayuna OSS

## 0.1.8 (2026-10-03)

### 🩹 Fixes

- Updated jest.config.cts templates and README ([820f5d3](https://github.com/ayunaoss/ayuna-nxtools/commit/820f5d3))

### ❤️ Thank You

- Ayuna OSS

## 0.1.7 (2026-10-02)

### 🩹 Fixes

- jest and swc config fixes ([bc0fdee](https://github.com/ayunaoss/ayuna-nxtools/commit/bc0fdee))
- name issue with bufgen/files/ts/jest.config.cts template ([1e4beb9](https://github.com/ayunaoss/ayuna-nxtools/commit/1e4beb9))

### ❤️ Thank You

- Ayuna OSS

## 0.1.6 (2026-09-27)

### 🩹 Fixes

- Fixed hardcoded namespace in golang bufgen import for go-app generator ([241ac68](https://github.com/ayunaoss/ayuna-nxtools/commit/241ac68))
- Updated golangci.yml template for go-lib and go-app ([de12a21](https://github.com/ayunaoss/ayuna-nxtools/commit/de12a21))

### ❤️ Thank You

- Ayuna OSS

## 0.1.5 (2026-09-27)

### 🩹 Fixes

- Added missing template files folder for generators ([758b6f2](https://github.com/ayunaoss/ayuna-nxtools/commit/758b6f2))
- Updated README to use namespace based command for nx ([f97df5b](https://github.com/ayunaoss/ayuna-nxtools/commit/f97df5b))

### ❤️ Thank You

- Ayuna OSS

## 0.1.4 (2026-09-27)

### 🩹 Fixes

- Removed hardcoded author info from pyproject.toml skeleton ([850ec7e](https://github.com/ayunaoss/ayuna-nxtools/commit/850ec7e))

### ❤️ Thank You

- Ayuna OSS

## 0.1.3 (2026-09-20)

Updated README for SEO.

## 0.1.2 (2026-09-15)

### 🩹 Fixes

- Updated github actions to stop auto triggering ([48c7f18](https://github.com/ayunaoss/ayuna-nxtools/commit/48c7f18))

### ❤️ Thank You

- Ayuna OSS

## 0.1.1 (2026-09-13)

### 🩹 Fixes

- Added the missing skel/pyproject.toml file to the package ([8698fb1](https://github.com/ayunaoss/ayuna-nxtools/commit/8698fb1))
- Fixed gitignore issue with pyproject.toml ([3cb6626](https://github.com/ayunaoss/ayuna-nxtools/commit/3cb6626))
- Added email regex to py and ts generators ([2a697da](https://github.com/ayunaoss/ayuna-nxtools/commit/2a697da))

### ❤️ Thank You

- Ayuna OSS

## 0.1.0 (2026-09-13)

### 🩹 Fixes

- Updated readme for tools/scaffold ([c6474c8](https://github.com/ayunaoss/ayuna-nxtools/commit/c6474c8))

### ❤️ Thank You

- Ayuna OSS
