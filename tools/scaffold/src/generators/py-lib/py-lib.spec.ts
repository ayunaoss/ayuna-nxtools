import { readProjectConfiguration, type Tree } from '@nx/devkit';
import { createTreeWithEmptyWorkspace } from '@nx/devkit/testing';

import { pyLibGenerator } from './py-lib.js';
import type { PyLibGeneratorSchema } from './schema.js';

describe('py-lib generator', () => {
  let tree: Tree;
  const options: PyLibGeneratorSchema = {
    name: 'test',
    repoNamespace: 'test-namespace',
    authorName: 'Test Author',
    authorEmail: 'test@example.com',
    summary: 'This is a test Python library',
  };

  beforeEach(() => {
    tree = createTreeWithEmptyWorkspace();
  });

  it('should run successfully', async () => {
    await pyLibGenerator(tree, options);
    const config = readProjectConfiguration(tree, 'test-namespace-test');
    expect(config).toBeDefined();
  });

  it('adds lint, typecheck and test targets and a non-destructive build', async () => {
    await pyLibGenerator(tree, options);
    const { targets } = readProjectConfiguration(tree, 'test-namespace-test');
    const cwd = 'libs/py/test-namespace-test';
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
    await pyLibGenerator(tree, options);
    const pyproject = tree.read('libs/py/test-namespace-test/pyproject.toml', 'utf-8');
    expect(pyproject).toContain('license = "MIT"');
    expect(pyproject).not.toContain('license-files');
    expect(tree.exists('libs/py/test-namespace-test/LICENSE')).toBe(false);
  });

  it('copies the root LICENSE and uses the license option', async () => {
    tree.write('LICENSE', 'Apache License');
    await pyLibGenerator(tree, { ...options, license: 'Apache-2.0' });
    const pyproject = tree.read('libs/py/test-namespace-test/pyproject.toml', 'utf-8');
    expect(pyproject).toContain('license = "Apache-2.0"');
    expect(pyproject).toContain('license-files = ["LICENSE"]');
    expect(tree.read('libs/py/test-namespace-test/LICENSE', 'utf-8')).toBe('Apache License');
  });

  it('does not copy a root LICENSE for another license, nor declare non-SPDX text', async () => {
    tree.write('LICENSE', 'MIT License');
    tree.write('package.json', JSON.stringify({ name: 'root', license: 'MIT' }));
    await pyLibGenerator(tree, { ...options, license: 'Proprietary' });
    const pyproject = tree.read('libs/py/test-namespace-test/pyproject.toml', 'utf-8');
    expect(pyproject).not.toMatch(/^license/m);
    expect(pyproject).toMatch(/requires-python = "[^"]+"\nauthors = /);
    expect(tree.exists('libs/py/test-namespace-test/LICENSE')).toBe(false);
  });

  it('writes author and summary text verbatim, escaped for TOML and Python', async () => {
    const summary = `Fish & "chips" <x>`;
    await pyLibGenerator(tree, { ...options, authorName: `O'Brien & "Co"`, summary });
    const pyproject = tree.read('libs/py/test-namespace-test/pyproject.toml', 'utf-8') ?? '';
    expect(pyproject).toContain(`description = "Fish & \\"chips\\" <x>"`);
    expect(pyproject).toContain(`name = "O'Brien & \\"Co\\""`);
    const init = tree.read(
      'libs/py/test-namespace-test/src/test_namespace_test/__init__.py',
      'utf-8',
    );
    expect(init).toContain(`"""Fish & \\"chips\\" <x>"""`);
  });
  it('marks the package as typed', async () => {
    await pyLibGenerator(tree, options);
    expect(tree.exists('libs/py/test-namespace-test/src/test_namespace_test/py.typed')).toBe(true);
  });
});
