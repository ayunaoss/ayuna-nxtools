import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { addProjectConfiguration, formatFiles, generateFiles, names, type Tree } from '@nx/devkit';
import {
  copyRootLicense,
  DEFAULT_LICENSE,
  pyProjectLicenseLines,
  pythonProjectTargets,
  textHelpers,
  updateRootPyProjectToml,
} from '../../utils.js';
import type { PyAppGeneratorSchema } from './schema.js';

const generatorDirectory = dirname(fileURLToPath(import.meta.url));

export async function pyAppGenerator(tree: Tree, options: PyAppGeneratorSchema) {
  const resolvedNames = names(options.name);
  const resolvedNs = names(options.repoNamespace);

  const projectName = `${resolvedNs.fileName}-${resolvedNames.fileName}`;
  const projectRoot = `apps/py/${projectName}`;

  addProjectConfiguration(tree, projectName, {
    root: projectRoot,
    projectType: 'application',
    sourceRoot: projectRoot,
    targets: pythonProjectTargets(projectRoot),
  });

  const license = options.license ?? DEFAULT_LICENSE;
  const hasLicenseFile = copyRootLicense(tree, projectRoot, license);

  generateFiles(tree, join(generatorDirectory, 'files'), projectRoot, {
    name: resolvedNames.fileName,
    projectName: projectName,
    projectNameClass: resolvedNames.className,
    projectNameSnake: projectName.replace(/-/g, '_'),
    repoNamespace: resolvedNs.fileName,
    repoNamespaceClass: resolvedNs.className,
    authorName: options.authorName,
    authorEmail: options.authorEmail,
    licenseLines: pyProjectLicenseLines(license, hasLicenseFile),
    summary: options.summary ?? 'My sample Python application',
    ...textHelpers,
    tmpl: '',
  });

  updateRootPyProjectToml(tree, projectRoot, projectName);
  await formatFiles(tree);
}

export default pyAppGenerator;
