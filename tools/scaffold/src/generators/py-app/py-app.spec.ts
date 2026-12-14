import { readProjectConfiguration, type Tree } from '@nx/devkit';
import { createTreeWithEmptyWorkspace } from '@nx/devkit/testing';

import { pyAppGenerator } from './py-app.js';
import type { PyAppGeneratorSchema } from './schema.js';

describe('py-app generator', () => {
  let tree: Tree;
  const options: PyAppGeneratorSchema = {
    name: 'test',
    repoNamespace: 'test-namespace',
    authorName: 'Test Author',
    authorEmail: 'author@test.com',
    summary: 'Test summary',
  };

  beforeEach(() => {
    tree = createTreeWithEmptyWorkspace();
  });

  it('should run successfully', async () => {
    await pyAppGenerator(tree, options);
    const config = readProjectConfiguration(tree, 'test-namespace-test');
    expect(config).toBeDefined();
  });

  it('adds lint, typecheck and test targets and a non-destructive build', async () => {
    await pyAppGenerator(tree, options);
    const { targets } = readProjectConfiguration(tree, 'test-namespace-test');
    const cwd = 'apps/py/test-namespace-test';
    expect(targets).toEqual({
      build: {
        executor: 'nx:run-commands',
        options: { command: 'uv sync --active --all-groups --inexact', cwd },
      },
      lint: {
        executor: 'nx:run-commands',
        options: { command: 'uv run --active ruff check .', cwd },
      },
      typecheck: {
        executor: 'nx:run-commands',
        options: { command: 'uv run --active ty check', cwd },
      },
      test: {
        executor: 'nx:run-commands',
        options: { command: 'uv run --active --group test pytest', cwd },
      },
    });
    expect(tree.read(`${cwd}/tests/test_test_namespace_test.py`, 'utf-8')).toContain(
      'import test_namespace_test',
    );
    expect(tree.exists(`${cwd}/__init__.py`)).toBe(false);
  });

  it('sets license and only lists license-files when a LICENSE is copied', async () => {
    await pyAppGenerator(tree, options);
    const pyproject = tree.read('apps/py/test-namespace-test/pyproject.toml', 'utf-8');
    expect(pyproject).toContain('license = "MIT"');
    expect(pyproject).not.toContain('license-files');
    expect(tree.exists('apps/py/test-namespace-test/LICENSE')).toBe(false);
  });

  it('copies the root LICENSE and uses the license option', async () => {
    tree.write('LICENSE', 'Apache License');
    await pyAppGenerator(tree, { ...options, license: 'Apache-2.0' });
    const pyproject = tree.read('apps/py/test-namespace-test/pyproject.toml', 'utf-8');
    expect(pyproject).toContain('license = "Apache-2.0"');
    expect(pyproject).toContain('license-files = ["LICENSE"]');
    expect(tree.read('apps/py/test-namespace-test/LICENSE', 'utf-8')).toBe('Apache License');
  });

  it('does not copy a root LICENSE for another license, nor declare non-SPDX text', async () => {
    tree.write('LICENSE', 'MIT License');
    tree.write('package.json', JSON.stringify({ name: 'root', license: 'MIT' }));
    await pyAppGenerator(tree, { ...options, license: 'Proprietary' });
    const pyproject = tree.read('apps/py/test-namespace-test/pyproject.toml', 'utf-8');
    expect(pyproject).not.toMatch(/^license/m);
    expect(pyproject).toMatch(/requires-python = "[^"]+"\nauthors = /);
    expect(tree.exists('apps/py/test-namespace-test/LICENSE')).toBe(false);
  });
});
