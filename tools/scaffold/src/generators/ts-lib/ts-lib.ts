import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { addProjectConfiguration, formatFiles, generateFiles, names, type Tree } from '@nx/devkit';
import {
  copyRootLicense,
  DEFAULT_LICENSE,
  packageJsonLicense,
  textHelpers,
  updatePnpmWorkspace,
} from '../../utils.js';
import type { TsLibGeneratorSchema } from './schema.js';

const generatorDirectory = dirname(fileURLToPath(import.meta.url));

export async function tsLibGenerator(tree: Tree, options: TsLibGeneratorSchema) {
  const resolvedNames = names(options.name);
  const resolvedNs = names(options.repoNamespace);

  const projectName = `${resolvedNs.fileName}-${resolvedNames.fileName}`;
  const projectRoot = `libs/ts/${projectName}`;

  addProjectConfiguration(tree, projectName, {
    root: projectRoot,
    projectType: 'library',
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

  const license = options.license ?? DEFAULT_LICENSE;

  generateFiles(tree, join(generatorDirectory, 'files'), projectRoot, {
    name: resolvedNames.fileName,
    nameClass: resolvedNames.className,
    namePropertyName: resolvedNames.propertyName,
    projectName,
    repoNamespace: resolvedNs.fileName,
    repoNamespaceClass: resolvedNs.className,
    authorName: options.authorName,
    authorEmail: options.authorEmail,
    license: packageJsonLicense(license),
    summary: options.summary ?? 'My sample TypeScript library',
    ...textHelpers,
    tmpl: '',
  });

  copyRootLicense(tree, projectRoot, license);
  updatePnpmWorkspace(tree, projectRoot);
  await formatFiles(tree);
}

export default tsLibGenerator;
