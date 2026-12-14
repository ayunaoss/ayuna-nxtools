import { readProjectConfiguration, type Tree } from '@nx/devkit';
import { createTreeWithEmptyWorkspace } from '@nx/devkit/testing';

import { goAppGenerator } from './go-app.js';
import type { GoAppGeneratorSchema } from './schema.js';

describe('go-app generator', () => {
  let tree: Tree;
  const options: GoAppGeneratorSchema = {
    repoNamespace: 'acme',
    name: 'test',
    modulePrefix: 'github.com/org/source',
  };

  beforeEach(() => {
    tree = createTreeWithEmptyWorkspace();
  });

  it('should run successfully', async () => {
    await goAppGenerator(tree, options);
    const config = readProjectConfiguration(tree, 'test');
    expect(config).toBeDefined();
  });

  it('builds into dist and ships a linted entry point', async () => {
    await goAppGenerator(tree, options);
    const config = readProjectConfiguration(tree, 'test');
    expect(config.targets?.build.options.command).toBe('go mod tidy && go build -v -o dist/ ./...');
    expect(tree.read('apps/go/test/main.go', 'utf-8')).toMatch(/^\/\/ Package main /);
    expect(tree.read('apps/go/test/.golangci.yml', 'utf-8')).toMatch(/^version: "2"\n/);
  });
});
