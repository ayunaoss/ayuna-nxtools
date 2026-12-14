import { readProjectConfiguration, type Tree } from '@nx/devkit';
import { createTreeWithEmptyWorkspace } from '@nx/devkit/testing';

import { initBufgenGenerator } from './bufgen.js';
import type { InitBufgenGeneratorSchema } from './schema.js';

describe('bufgen generator', () => {
  let tree: Tree;
  const options: InitBufgenGeneratorSchema = {
    repoNamespace: 'testns',
    authorName: 'Test Author',
    authorEmail: 'test@example.com',
    license: 'MIT',
  };

  beforeEach(() => {
    tree = createTreeWithEmptyWorkspace();
  });

  it('should run successfully', async () => {
    await initBufgenGenerator(tree, options);
    const config = readProjectConfiguration(tree, 'testns-bufgen');
    expect(config).toBeDefined();
  });

  it('does not lint or jest-test generated TypeScript', async () => {
    await initBufgenGenerator(tree, options);
    const pkg = JSON.parse(tree.read('bufgen/ts/package.json', 'utf-8') ?? '{}');
    expect(pkg.scripts.lint).toBeUndefined();
    expect(pkg.scripts.test).toBeUndefined();
    expect(pkg.devDependencies.typescript).toBe('~6.0.3');
    expect(tree.exists('bufgen/py/__init__.py')).toBe(false);
  });

  it('copies the root LICENSE into the published packages', async () => {
    tree.write('LICENSE', 'Apache License');
    await initBufgenGenerator(tree, { ...options, license: 'Apache-2.0' });
    expect(tree.read('bufgen/ts/LICENSE', 'utf-8')).toBe('Apache License');
    expect(tree.read('bufgen/py/LICENSE', 'utf-8')).toBe('Apache License');
    const pyproject = tree.read('bufgen/py/pyproject.toml', 'utf-8');
    expect(pyproject).toContain('license = "Apache-2.0"');
    expect(pyproject).toContain('license-files = ["LICENSE"]');
  });

  it('omits license-files without a LICENSE and license for non-SPDX text', async () => {
    await initBufgenGenerator(tree, { ...options, license: 'Refer to LICENSE file' });
    const pyproject = tree.read('bufgen/py/pyproject.toml', 'utf-8');
    expect(pyproject).not.toMatch(/^license/m);
  });

  it('syncs bufgen/py without uninstalling sibling packages', async () => {
    await initBufgenGenerator(tree, options);
    const config = readProjectConfiguration(tree, 'testns-bufgen');
    expect(config.targets?.pysync.options.command).toBe('uv sync --active --all-groups --inexact');
  });
  it('emits JavaScript for the TypeScript package, not only declarations', async () => {
    await initBufgenGenerator(tree, options);
    const tsconfig = JSON.parse(tree.read('bufgen/ts/tsconfig.json', 'utf-8') ?? '{}');
    expect(tsconfig.compilerOptions.emitDeclarationOnly).toBe(false);
  });
});
