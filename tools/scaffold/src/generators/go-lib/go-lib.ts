import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { addProjectConfiguration, formatFiles, generateFiles, names, type Tree } from '@nx/devkit';
import {
  assertGoModulePrefix,
  goDocSummary,
  goPackageName,
  textHelpers,
  updateGoWork,
} from '../../utils.js';
import type { GoLibGeneratorSchema } from './schema.js';

const generatorDirectory = dirname(fileURLToPath(import.meta.url));

export async function goLibGenerator(tree: Tree, options: GoLibGeneratorSchema) {
  const resolvedNames = names(options.name);
  const resolvedNs = names(options.repoNamespace);
  const projectRoot = `libs/go/${resolvedNames.fileName}`;

  // A Go package clause needs an identifier: `core-lib` becomes package `corelib`.
  const packageName = goPackageName(resolvedNames.fileName);
  const summary = options.summary ?? 'My sample Go library';

  // Construct the module path for the Go library
  const prefix = assertGoModulePrefix(options.modulePrefix ?? 'github.com/org/project');
  const modulePath = `${prefix}/${projectRoot}`;

  addProjectConfiguration(tree, resolvedNames.fileName, {
    root: projectRoot,
    sourceRoot: projectRoot,
    projectType: 'library',
    targets: {
      build: {
        executor: 'nx:run-commands',
        options: {
          command: `go mod tidy && go build -v ./...`,
          cwd: projectRoot,
        },
      },
      test: {
        executor: 'nx:run-commands',
        options: {
          command: `go test -v -race ./...`,
          cwd: projectRoot,
        },
      },
      lint: {
        executor: 'nx:run-commands',
        options: {
          command: `golangci-lint run`,
          cwd: projectRoot,
        },
      },
    },
  });

  generateFiles(tree, join(generatorDirectory, 'files'), projectRoot, {
    repoNamespace: resolvedNs.fileName,
    repoNamespaceClass: resolvedNs.className,
    name: resolvedNames.fileName,
    nameClass: resolvedNames.className,
    packageName,
    summary,
    docSummary: goDocSummary(summary),
    modulePrefix: prefix,
    modulePath,
    ...textHelpers,
    tmpl: '',
  });

  updateGoWork(tree, projectRoot);
  await formatFiles(tree);
}

export default goLibGenerator;
