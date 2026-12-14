import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { addProjectConfiguration, formatFiles, generateFiles, names, type Tree } from '@nx/devkit';
import { assertGoModulePrefix, goDocSummary, textHelpers, updateGoWork } from '../../utils.js';
import type { GoAppGeneratorSchema } from './schema.js';

const generatorDirectory = dirname(fileURLToPath(import.meta.url));

export async function goAppGenerator(tree: Tree, options: GoAppGeneratorSchema) {
  const resolvedNames = names(options.name);
  const resolvedNs = names(options.repoNamespace);
  const projectRoot = `apps/go/${resolvedNames.fileName}`;

  const summary = options.summary ?? 'My sample Go application';

  // Construct the module path for the Go application
  const prefix = assertGoModulePrefix(options.modulePrefix ?? 'github.com/org/project');
  const modulePath = `${prefix}/${projectRoot}`;

  addProjectConfiguration(tree, resolvedNames.fileName, {
    root: projectRoot,
    sourceRoot: projectRoot,
    projectType: 'application',
    targets: {
      build: {
        executor: 'nx:run-commands',
        options: {
          command: `go mod tidy && go build -v -o dist/ ./...`,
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

export default goAppGenerator;
