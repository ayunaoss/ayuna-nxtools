import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { addProjectConfiguration, formatFiles, generateFiles, names, type Tree } from '@nx/devkit';

import {
  assertGoModulePrefix,
  DEFAULT_LICENSE,
  packageJsonLicense,
  textHelpers,
  updatePnpmWorkspace,
} from '../../utils.js';
import type { InitTypegenGeneratorSchema } from './schema.js';

const generatorDirectory = dirname(fileURLToPath(import.meta.url));

export async function initTypegenGenerator(tree: Tree, options: InitTypegenGeneratorSchema) {
  const resolvedNs = names(options.repoNamespace);
  const ns = resolvedNs.fileName;

  // The namespace also names the TypeSpec namespace and a Python package.
  if (!/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(ns)) {
    throw new Error(
      `typegen needs a repository namespace of lowercase letters, digits and hyphens that ` +
        `starts with a letter, not '${options.repoNamespace}'.`,
    );
  }

  // orval's config key and its access in the spec: quoted only when not an identifier.
  const isIdentifier = /^[a-z][a-z0-9]*$/.test(ns);
  const goModPrefix = assertGoModulePrefix(options.goModPrefix ?? 'github.com/org/project');
  const goModulePath = `${goModPrefix}/libs/go/gotypes`;

  addProjectConfiguration(tree, `${ns}-typegen`, {
    root: 'typegen',
    sourceRoot: 'typegen',
    projectType: 'library',
    targets: {
      build: {
        executor: 'nx:run-commands',
        options: {
          command: 'echo -e "Build is just a placeholder"',
          cwd: 'typegen',
        },
      },
    },
  });

  generateFiles(tree, join(generatorDirectory, 'files'), 'typegen', {
    goModulePath,
    goModPrefix,
    ...textHelpers,
    repoNamespace: ns,
    repoNamespaceClass: resolvedNs.className,
    repoNamespaceSnake: ns.replace(/-/g, '_'),
    repoNamespaceKey: isIdentifier ? ns : `'${ns}'`,
    repoNamespaceAccess: isIdentifier ? `.${ns}` : `['${ns}']`,
    authorName: options.authorName,
    authorEmail: options.authorEmail,
    license: packageJsonLicense(options.license ?? DEFAULT_LICENSE),
    tmpl: '',
  });

  updatePnpmWorkspace(tree, 'typegen');
  await formatFiles(tree);
}

export default initTypegenGenerator;
