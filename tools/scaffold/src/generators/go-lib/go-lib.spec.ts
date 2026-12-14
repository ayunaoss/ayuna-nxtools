import { readProjectConfiguration, type Tree } from '@nx/devkit';
import { createTreeWithEmptyWorkspace } from '@nx/devkit/testing';

import { goLibGenerator } from './go-lib.js';
import type { GoLibGeneratorSchema } from './schema.js';

describe('go-lib generator', () => {
  let tree: Tree;
  const options: GoLibGeneratorSchema = {
    repoNamespace: 'acme',
    name: 'test',
    modulePrefix: 'github.com/org/source',
  };

  beforeEach(() => {
    tree = createTreeWithEmptyWorkspace();
  });

  it('should run successfully', async () => {
    await goLibGenerator(tree, options);
    const config = readProjectConfiguration(tree, 'test');
    expect(config).toBeDefined();
  });

  it('derives a valid Go package name from a kebab-case name', async () => {
    await goLibGenerator(tree, { ...options, name: 'core-lib' });
    const source = tree.read('libs/go/core-lib/core-lib.go', 'utf-8');
    expect(source).toContain('package corelib\n');
    expect(source).toContain('// Package corelib is the core-lib library.');
    expect(source).toContain('// Hello returns');
    expect(source).toContain('\treturn fmt.Sprintf');
    expect(source).not.toMatch(/^ +\S/m);
  });

  it('ships a golangci-lint v2 config', async () => {
    await goLibGenerator(tree, options);
    expect(tree.exists('libs/go/test/golangci.yml')).toBe(false);
    expect(tree.read('libs/go/test/.golangci.yml', 'utf-8')).toMatch(/^version: "2"\n/);
  });

  it('leaves out the summary paragraph for an empty summary', async () => {
    await goLibGenerator(tree, { ...options, summary: '' });
    const source = tree.read('libs/go/test/test.go', 'utf-8');
    expect(source).toMatch(/^\/\/ Package test is the test library\.\npackage test\n/);
  });

  it('names the project after its folder', async () => {
    await goLibGenerator(tree, { ...options, name: 'CoreLib' });
    expect(readProjectConfiguration(tree, 'core-lib').root).toBe('libs/go/core-lib');
  });
});
