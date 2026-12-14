import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { addProjectConfiguration, formatFiles, generateFiles, names, type Tree } from '@nx/devkit';
import {
  DEFAULT_LICENSE,
  packageJsonLicense,
  textHelpers,
  updatePnpmWorkspace,
} from '../../utils.js';
import type { TsAppGeneratorSchema } from './schema.js';

const generatorDirectory = dirname(fileURLToPath(import.meta.url));

export async function tsAppGenerator(tree: Tree, options: TsAppGeneratorSchema) {
  const resolvedNames = names(options.name);
  const resolvedNs = names(options.repoNamespace);

  const projectName = `${resolvedNs.fileName}-${resolvedNames.fileName}`;
  const projectRoot = `apps/ts/${projectName}`;

  addProjectConfiguration(tree, projectName, {
    root: projectRoot,
    projectType: 'application',
    sourceRoot: projectRoot,
    targets: {
      build: {
        executor: 'nx:run-commands',
        dependsOn: ['^build'],
        options: {
          command: `pnpm run build`,
          cwd: projectRoot,
        },
      },
      lint: {
        executor: 'nx:run-commands',
        options: {
          command: `biome check src`,
          cwd: projectRoot,
        },
      },
      test: {
        executor: 'nx:run-commands',
        dependsOn: ['^build'],
        options: {
          command: `pnpm run test`,
          cwd: projectRoot,
        },
      },
      // Merged into the typecheck target inferred by @nx/js/typescript: workspace packages
      // resolve to their built `dist`, so build them first.
      typecheck: {
        dependsOn: ['^typecheck', '^build'],
      },
    },
  });

  generateFiles(tree, join(generatorDirectory, 'files'), projectRoot, {
    name: resolvedNames.fileName,
    nameClass: resolvedNames.className,
    namePropertyName: resolvedNames.propertyName,
    projectName,
    repoNamespace: resolvedNs.fileName,
    repoNamespaceClass: resolvedNs.className,
    authorName: options.authorName,
    authorEmail: options.authorEmail,
    license: packageJsonLicense(options.license ?? DEFAULT_LICENSE),
    summary: options.summary ?? 'My sample TypeScript application',
    ...textHelpers,
    tmpl: '',
  });

  updatePnpmWorkspace(tree, projectRoot);
  await formatFiles(tree);
}

export default tsAppGenerator;
