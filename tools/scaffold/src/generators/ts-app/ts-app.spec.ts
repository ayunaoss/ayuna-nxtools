import { readProjectConfiguration, type Tree } from '@nx/devkit';
import { createTreeWithEmptyWorkspace } from '@nx/devkit/testing';
import type { TsAppGeneratorSchema } from './schema.js';
import { tsAppGenerator } from './ts-app.js';

describe('ts-app generator', () => {
  let tree: Tree;
  const options: TsAppGeneratorSchema = {
    name: 'test',
    repoNamespace: 'test-namespace',
    authorName: 'Test Author',
    authorEmail: 'test@example.com',
    summary: 'This is a test TypeScript application',
  };

  beforeEach(() => {
    tree = createTreeWithEmptyWorkspace();
  });

  it('should run successfully', async () => {
    await tsAppGenerator(tree, options);
    const config = readProjectConfiguration(tree, 'test-namespace-test');
    expect(config).toBeDefined();
  });

  it('typechecks with declarations into out-tsc and builds with tsconfig.app.json', async () => {
    await tsAppGenerator(tree, { ...options, license: 'Apache-2.0' });
    const root = 'apps/ts/test-namespace-test';
    const tsconfig = JSON.parse(tree.read(`${root}/tsconfig.json`, 'utf-8') ?? '{}');
    expect(tsconfig.compilerOptions).toMatchObject({
      declaration: true,
      composite: true,
      outDir: 'out-tsc',
    });
    const appTsconfig = JSON.parse(tree.read(`${root}/tsconfig.app.json`, 'utf-8') ?? '{}');
    expect(appTsconfig).toMatchObject({
      extends: './tsconfig.json',
      compilerOptions: { outDir: 'dist', declaration: false, composite: false },
    });
    const pkg = JSON.parse(tree.read(`${root}/package.json`, 'utf-8') ?? '{}');
    expect(pkg.scripts.build).toContain('tsc -p tsconfig.app.json');
    expect(pkg.license).toBe('Apache-2.0');
    expect(pkg.devDependencies.typescript).toBe('~6.0.3');
    expect(tree.read(`${root}/src/index.spec.ts`, 'utf-8')).toContain("from './index.js'");
  });

  it('builds workspace dependencies before build, test and typecheck', async () => {
    await tsAppGenerator(tree, options);
    const { targets } = readProjectConfiguration(tree, 'test-namespace-test');
    expect(targets?.build.dependsOn).toEqual(['^build']);
    expect(targets?.test.dependsOn).toEqual(['^build']);
    expect(targets?.typecheck).toEqual({ dependsOn: ['^typecheck', '^build'] });
  });
});
