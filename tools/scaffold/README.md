# @ayunaio/scaffold

[![npm version](https://img.shields.io/npm/v/@ayunaio/scaffold.svg?style=flat-square)](https://www.npmjs.com/package/@ayunaio/scaffold)
[![npm downloads](https://img.shields.io/npm/dm/@ayunaio/scaffold.svg?style=flat-square)](https://www.npmjs.com/package/@ayunaio/scaffold)
[![GitHub license](https://img.shields.io/github/license/ayunaoss/ayuna-nxtools.svg?style=flat-square)](LICENSE)

> Multi-language scaffolding generators and workspace management executors for [Nx](https://nx.dev) monorepos. Part of the [ayuna-nxtools](https://github.com/ayunaoss/ayuna-nxtools) suite.

---

## Supported Stacks

`@ayunaio/scaffold` provides opinionated **[nx](https://nx.dev)** project generators for:

* **Buf:** Protobuf based code generation using **[buf](https://buf.build)**
* **Golang:** `go.mod` based setup targeting Go 1.27+
* **Python:** `uv` based dependency and environment management targeting Python 3.12+
* **TypeScript:** `pnpm` based configuration targeting Node.js 24+ (LTS)

The provided generators are;

* **bufgen**: Codegen using **[buf](https://buf.build)** and protobuf definitions
* **typegen**: Codegen using **[TypeSpec](https://typespec.io/)** definitions
* **go-lib**: Golang library project using `go 1.27`
* **go-app**: Golang application project using `go 1.27`
* **py-lib**: Python library project using `uv` with `python 3.12`; `lint` (ruff), `typecheck` ([ty](https://docs.astral.sh/ty/)) and `test` (pytest) targets
* **py-app**: Python application project using `uv` with `python 3.12`; `lint` (ruff), `typecheck` ([ty](https://docs.astral.sh/ty/)) and `test` (pytest) targets
* **ts-lib**: TypeScript library project using `pnpm` with `nodejs 24.x`
* **ts-app**: TypeScript application project using `pnpm` with `nodejs 24.x`

The provided executors are;

* **workspace-sync**: Synchronize the workspace state
* **projects-sync**: Register missing projects in the workspace files only, without installing or building
* **workspace-purge**: Purge the workspace state

## Installation

**@ayunaio/scaffold** is intended to be installed inside an **[nx](https://nx.dev)** workspace project.

### Prerequisites

Complete the following steps before proceeding with the plugin installation.

1. Install **[nx](https://nx.dev/docs/getting-started/installation)** tool
2. Install **[pnpm](https://pnpm.io/installation#on-posix-systems)** package manager
3. Initialize the Nx workspace
   1. Create a **[new project workspace](https://nx.dev/docs/getting-started/tutorials/crafting-your-workspace#creating-a-workspace)**, if you are starting from scratch
   2. Turn your **[existing monorepo](https://nx.dev/docs/getting-started/start-with-existing-project)** into Nx workspace project otherwise

### Install plugin with workspace dependencies

```bash
## Install nx plugin package in the monorepo root
pnpm nx add @nx/plugin

## Install scaffold tool
pnpm add -D @ayunaio/scaffold -w
## Approve builds for the scaffold tool
pnpm approve-builds --all

## Install buf tool
pnpm add -D @bufbuild/buf -w
## Approve builds for the buf tool
pnpm approve-builds --all
```

### Add plugin provided executors

Ensure that the `nx.json` files under the monorepo root contains the following entries.

```json
"targetDefaults": {
    "workspace-sync": {
      "executor": "@ayunaio/scaffold:workspace-sync",
      "cache": false
    },
    "workspace-purge": {
      "executor": "@ayunaio/scaffold:workspace-purge",
      "cache": false
    },
    "projects-sync": {
      "executor": "@ayunaio/scaffold:projects-sync",
      "cache": false
    }
}
```

Ensure that the `package.json` file in the monorepo root contains the following entries.

```json
"nx": {
    "targets": {
      "workspace-sync": {},
      "workspace-purge": {},
      "projects-sync": {}
    }
}
```

Finally, run the following commands to update the nx workspace for your monorepo.

```bash
pnpm nx affected -t build
pnpm nx sync
```

## Manage Projects

The recommended project scaffolding practice for monorepos using golang, python and typescript.
All the commands given below, should be run from the monorepo root, unless stated otherwise.

> **NOTE**: Recommendations for consistent monorepo structure.
>
> 1. Use the same `<repo-namespace>` value for all projects.
> 2. Use the same `<go-modules-prefix>` value for all projects.
> 3. Ensure to use quotes while providing `<project-summary>` values.
> 4. The `<license-type>` is an SPDX expression like `MIT`, `Apache-2.0` or `MIT OR Apache-2.0` (written in its canonical case), or another value npm accepts, such as `UNLICENSED` or `SEE LICENSE IN <file>`. `bufgen` requires `--license`; `typegen`, `py-lib`, `py-app`, `ts-lib` and `ts-app` default to `MIT`; `go-lib` and `go-app` have no license option. The monorepo root `LICENSE` file, when present, is copied into the published projects (`bufgen/py`, `bufgen/ts`, `py-lib`, `py-app`, `ts-lib`) whose license matches the root `package.json` `license` (or always, when the root declares none); for any other license, add the project's `LICENSE` yourself. Python projects declare the license only when it is a valid SPDX expression (`LicenseRef-...` included), as Python build tools reject other text such as `UNLICENSED` or `Proprietary`.
> 5. Use one of `bufgen` or `typegen` to generate common types for polyglot projects. Using both could make the codebase complex and harder to maintain.

---

### Initialize bufgen structure

```bash
# Initialize the bufgen structure - buf.build configurations.
# This creates 'bufgen' folder in the monorepo root and adds
# buf.yaml, buf.gen.yaml and namespace folder to add .proto files.
pnpm nx g @ayunaio/scaffold:bufgen --repoNamespace <repo-namespace> --authorName <author-name> --authorEmail <author-email> --license <license-type> --goModPrefix <go-module-prefix>

# Generate code from .proto definitions (e.g., bufgen/<repo-namespace>/v1/greeting.proto)
# Ensure that you add the required .proto files before running this.
# This adds generated protobuf code for golang, python and typescript under
# bufgen/go, bufgen/py and bufgen/ts folders respectively.
pnpm nx run <repo-namespace>-bufgen:codegen

# Update the root-level go.work, pnpm-workspace.yaml and pyproject.toml
# to ensure bufgen/go, bufgen/py and bufgen/ts workspace entries are
# registered.
pnpm nx workspace-sync
pnpm nx sync
```

#### Generate clean and up-to-date bufgen code

```bash
# First, purge the generated stale code
pnpm nx run <repo-namespace>-bufgen:codepurge

# Then, regenerate the updated code
pnpm nx run <repo-namespace>-bufgen:codegen
```

---

### Initialize typegen structure

```bash
# Initialize the typegen structure - TypeSpec configurations.
# This creates 'typegen' typescript project and provides a
# Makefile to generate golang, python and typescript code from
# TypeSpec definitions in src/main.tsp file. Update the file
# and add the required model definitions and generate the code.
pnpm nx g @ayunaio/scaffold:typegen --repoNamespace <repo-namespace> --authorName <author-name> --authorEmail <author-email> --license <license-type> --goModPrefix <go-module-prefix>

# Synchronize the workspace
pnpm nx workspace-sync
pnpm nx sync

# Enter the typegen project directory and generate the code
cd typegen
make all

# Return to the monorepo root directory
cd ..

# Once again synchronize the workspace
pnpm nx workspace-sync
pnpm nx sync
```

> **NOTE**: The `make all` command scaffolds the following projects and populates the TypeSpec generated code appropriately.
>
> * Golang code under `libs/go/gotypes`
> * Python code under `libs/py/<repo-namespace>-pytypes`
> * TypeScript code under `libs/ts/<repo-namespace>-tstypes`: its `src/index.ts` exports the model types, and the zod schemas as `schemas`
>
> Each run regenerates the models from `src/main.tsp` and formats them (biome, ruff, gofmt), so the generated libraries pass lint. `make all` needs `make`, `uv` (it runs a pinned `datamodel-code-generator` with `uvx`), Go (it runs a pinned `oapi-codegen`), network access for those, and the TypeSpec compiler and orval installed by `pnpm nx workspace-sync`. The repository namespace must start with a letter.

---

### Generate libraries or applications as needed

```bash
# To generate a Go library and register it
# in root-level go.work file
pnpm nx g @ayunaio/scaffold:go-lib --repoNamespace <repo-namespace> --name <project-name> --modulePrefix <go-module-prefix> --summary <project-summary>

# To generate a Go application and register it
# in the root-level go.work file
pnpm nx g @ayunaio/scaffold:go-app --repoNamespace <repo-namespace> --name <project-name> --modulePrefix <go-module-prefix> --summary <project-summary>

# To generate a Python library and register it
# in the root-level pyproject.toml file
pnpm nx g @ayunaio/scaffold:py-lib --repoNamespace <repo-namespace> --name <project-name> --authorName <author-name> --authorEmail <author-email> --license <license-type> --summary <project-summary>

# To generate a Python application and register it
# in the root-level pyproject.toml file
pnpm nx g @ayunaio/scaffold:py-app --repoNamespace <repo-namespace> --name <project-name> --authorName <author-name> --authorEmail <author-email> --license <license-type> --summary <project-summary>

# To generate a TypeScript library and register it
# in the root-level pnpm-workspace.yaml file
pnpm nx g @ayunaio/scaffold:ts-lib --repoNamespace <repo-namespace> --name <project-name> --authorName <author-name> --authorEmail <author-email> --license <license-type> --summary <project-summary>

# To generate a TypeScript application and register it
# in the root-level pnpm-workspace.yaml file
pnpm nx g @ayunaio/scaffold:ts-app --repoNamespace <repo-namespace> --name <project-name> --authorName <author-name> --authorEmail <author-email> --license <license-type> --summary <project-summary>
```

---

### Sync workspace entries

In order to ensure all generated (using *pnpm nx g @ayunaio/scaffold:...*), workspace projects have their entries updated in the root-level go.work, pyproject.toml or pnpm-workspace.yaml, you can run the following idempotent command.

```bash
pnpm nx workspace-sync
pnpm nx sync
```

Besides registering the projects, `workspace-sync` prepares the bufgen code generation when `bufgen/buf.yaml` and `.proto` files under `bufgen` exist: it runs `buf dep update` when `bufgen/buf.lock` is missing (an existing lock is kept, so dependency versions stay pinned; run the bufgen `codegen` target to update them), `buf generate`, and `go mod tidy` in `bufgen/go`. It then runs `go work sync`, cleans and reinstalls the pnpm packages (`pnpm clean && pnpm install`), runs `uv sync --refresh --all-groups --all-packages` and builds every project.

> **NOTE**: The bufgen step needs `buf` (the `@bufbuild/buf` dev dependency installed above), the plugins listed in `bufgen/buf.gen.yaml` (the local `protoc-gen-openapi` must be on `PATH`) and network access to the [Buf Schema Registry](https://buf.build) for the remote plugins. If generation fails, the remaining steps still run: with earlier generated code in place it is kept and the sync succeeds with a warning; without it, the sync reports a failure once the other steps are done.

---

### Register projects only

`projects-sync` registers projects the same way as `workspace-sync`, but stops there: it does not resolve dependencies, clean, install or build. Use it when you want to control those steps yourself, for example in CI, after moving or copying project folders into `apps/<lang>/` or `libs/<lang>/`, or to register new projects without waiting for a full install and build.

It scans the following folders and adds every project that is missing from the root-level workspace files. Existing entries are kept, so the command is idempotent.

| Workspace file        | Projects (marker file)                                  |
| --------------------- | ------------------------------------------------------- |
| `go.work`             | `apps/go/*`, `libs/go/*`, `bufgen/go` (`go.mod`)         |
| `pyproject.toml`      | `apps/py/*`, `libs/py/*`, `bufgen/py` (`pyproject.toml`) |
| `pnpm-workspace.yaml` | `apps/ts/*`, `libs/ts/*`, `bufgen/ts`, `typegen` (`package.json`) |

```bash
# Register the missing projects only
pnpm nx projects-sync

# Then install and build as needed, for example
go work sync
pnpm install
uv sync --all-groups --all-packages
pnpm nx sync
```

> **NOTE**: `projects-sync` needs the `projects-sync` entries in `nx.json` and `package.json` shown under [Add plugin provided executors](#add-plugin-provided-executors). It only adds entries; to remove the entries of deleted projects, use `workspace-purge`.

---

### Cleanup stale workspace entries

In case you have manually deleted any of the generated projects, run the following command to remove their entries from the root-level go.work, pnpm-workspace.yaml and pyproject.toml files. Like `workspace-sync`, it then prepares the bufgen code generation, reinstalls the dependencies and builds every project. This command is idempotent.

```bash
pnpm nx workspace-purge
pnpm nx sync
```

---
