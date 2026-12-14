import { readProjectConfiguration, type Tree } from '@nx/devkit';
import { createTreeWithEmptyWorkspace } from '@nx/devkit/testing';
import type { TsLibGeneratorSchema } from './schema.js';
import { tsLibGenerator } from './ts-lib.js';

describe('ts-lib generator', () => {
  let tree: Tree;
  const options: TsLibGeneratorSchema = {
    name: 'test',
    repoNamespace: 'test-namespace',
    authorName: 'Test Author',
    authorEmail: 'test@example.com',
    summary: 'This is a test TypeScript library',
  };

  beforeEach(() => {
    tree = createTreeWithEmptyWorkspace();
  });

  it('should run successfully', async () => {
    await tsLibGenerator(tree, options);
    const config = readProjectConfiguration(tree, 'test-namespace-test');
    expect(config).toBeDefined();
  });

  it('keeps typecheck output out of src and ships a sample spec', async () => {
    await tsLibGenerator(tree, options);
    const root = 'libs/ts/test-namespace-test';
    const tsconfig = JSON.parse(tree.read(`${root}/tsconfig.json`, 'utf-8') ?? '{}');
    expect(tsconfig.compilerOptions).toMatchObject({ outDir: 'out-tsc', rootDir: 'src' });
    expect(tree.read(`${root}/src/index.spec.ts`, 'utf-8')).toContain("from './index.js'");
  });

  it('exports the package root from the built output', async () => {
    await tsLibGenerator(tree, options);
    const root = 'libs/ts/test-namespace-test';
    const pkg = JSON.parse(tree.read(`${root}/package.json`, 'utf-8') ?? '{}');
    expect(pkg.exports['.']).toEqual({
      import: { types: './dist/esm/index.d.ts', default: './dist/esm/index.js' },
      require: { types: './dist/cjs/index.d.ts', default: './dist/cjs/index.js' },
    });
    expect(pkg.scripts['build:cjs']).toContain("type: 'commonjs'");
    expect(pkg.devDependencies.typescript).toBe('~6.0.3');
    const cjs = JSON.parse(tree.read(`${root}/tsconfig.cjs.json`, 'utf-8') ?? '{}');
    expect(cjs.compilerOptions.moduleResolution).toBe('bundler');
  });

  it('uses the license option and copies the root LICENSE', async () => {
    tree.write('LICENSE', 'Apache License');
    await tsLibGenerator(tree, { ...options, license: 'Apache-2.0' });
    const root = 'libs/ts/test-namespace-test';
    const pkg = JSON.parse(tree.read(`${root}/package.json`, 'utf-8') ?? '{}');
    expect(pkg.license).toBe('Apache-2.0');
    expect(tree.read(`${root}/LICENSE`, 'utf-8')).toBe('Apache License');
  });

  it('defaults the license to MIT', async () => {
    await tsLibGenerator(tree, options);
    const pkg = JSON.parse(tree.read('libs/ts/test-namespace-test/package.json', 'utf-8') ?? '{}');
    expect(pkg.license).toBe('MIT');
    expect(tree.exists('libs/ts/test-namespace-test/LICENSE')).toBe(false);
  });

  it('builds workspace dependencies before build, test and typecheck', async () => {
    await tsLibGenerator(tree, options);
    const { targets } = readProjectConfiguration(tree, 'test-namespace-test');
    expect(targets?.build.dependsOn).toEqual(['^build']);
    expect(targets?.test.dependsOn).toEqual(['^build']);
    expect(targets?.typecheck).toEqual({ dependsOn: ['^typecheck', '^build'] });
  });
});
