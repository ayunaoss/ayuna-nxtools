import { readProjectConfiguration, type Tree } from '@nx/devkit';
import { createTreeWithEmptyWorkspace } from '@nx/devkit/testing';

import type { InitTypegenGeneratorSchema } from './schema.js';
import { initTypegenGenerator } from './typegen.js';

describe('typegen generator', () => {
  let tree: Tree;
  const options: InitTypegenGeneratorSchema = {
    repoNamespace: 'testns',
    authorName: 'Test Author',
    authorEmail: 'test@example.com',
  };

  beforeEach(() => {
    tree = createTreeWithEmptyWorkspace();
  });

  it('should run successfully', async () => {
    await initTypegenGenerator(tree, options);
    const config = readProjectConfiguration(tree, 'testns-typegen');
    expect(config).toBeDefined();
  });

  it('uses the license option, defaulting to MIT', async () => {
    await initTypegenGenerator(tree, options);
    let pkg = JSON.parse(tree.read('typegen/package.json', 'utf-8') ?? '{}');
    expect(pkg.license).toBe('MIT');

    tree = createTreeWithEmptyWorkspace();
    await initTypegenGenerator(tree, { ...options, license: 'Apache-2.0' });
    pkg = JSON.parse(tree.read('typegen/package.json', 'utf-8') ?? '{}');
    expect(pkg.license).toBe('Apache-2.0');
  });

  it('typechecks into out-tsc, builds with tsconfig.app.json and ships a sample spec', async () => {
    await initTypegenGenerator(tree, options);
    const tsconfig = JSON.parse(tree.read('typegen/tsconfig.json', 'utf-8') ?? '{}');
    expect(tsconfig.compilerOptions).toMatchObject({
      declaration: true,
      composite: true,
      outDir: 'out-tsc',
    });
    const appTsconfig = JSON.parse(tree.read('typegen/tsconfig.app.json', 'utf-8') ?? '{}');
    expect(appTsconfig).toMatchObject({
      extends: './tsconfig.json',
      compilerOptions: { outDir: 'dist', declaration: false, composite: false },
    });
    const pkg = JSON.parse(tree.read('typegen/package.json', 'utf-8') ?? '{}');
    expect(pkg.scripts.build).toContain('tsc -p tsconfig.app.json');
    expect(pkg.scripts.test).toBe('jest');
    expect(pkg.devDependencies.typescript).toBe('~6.0.3');
    const spec = tree.read('typegen/src/orval.config.spec.ts', 'utf-8');
    expect(spec).toContain("jest.mock('orval'");
    expect(spec).toContain('config.testns');
  });

  it('writes a Makefile that scaffolds with this plugin and formats generated code', async () => {
    await initTypegenGenerator(tree, { ...options, license: 'Apache-2.0' });
    const makefile = tree.read('typegen/Makefile', 'utf-8') ?? '';
    for (const generator of ['ts-lib', 'py-lib', 'go-lib']) {
      expect(makefile).toContain(`pnpm nx g @ayunaio/scaffold:${generator}`);
    }
    expect(makefile).not.toContain('@testns/scaffold');
    expect(makefile.match(/--license 'Apache-2.0'/g)).toHaveLength(2);
    expect(makefile).toContain('exec biome check --write src');
    expect(makefile).toContain('ruff check --fix . && uv run --active ruff format .');
    expect(makefile).toContain('gofmt -w $(GO_TYPES)');
    expect(makefile).toMatch(/^OAPI_CODEGEN_VERSION = v\d+\.\d+\.\d+$/m);
    expect(makefile).not.toContain('@latest');
    expect(makefile).toMatch(/^DATAMODEL_CODEGEN_VERSION = \d+\.\d+\.\d+$/m);
    expect(makefile).toContain("'datamodel-code-generator[ruff]==$(DATAMODEL_CODEGEN_VERSION)'");
    expect(makefile).toContain('pnpm exec tsp compile src');
    expect(makefile).toContain('pnpm exec orval');
    expect(makefile).not.toContain('npx ');
    expect(makefile).toContain('.NOTPARALLEL:');
    expect(makefile).toContain("export * from './models/index.js';");
    expect(makefile).toMatch(/^\t/m);
  });

  it('escapes author text for the Makefile shell, JSON and TypeSpec', async () => {
    await initTypegenGenerator(tree, { ...options, authorName: `O'Brien & "Co" $HOME` });
    const makefile = tree.read('typegen/Makefile', 'utf-8') ?? '';
    expect(makefile).toContain(`--authorName 'O'\\''Brien & "Co" $$HOME'`);
    const pkg = JSON.parse(tree.read('typegen/package.json', 'utf-8') ?? '{}');
    expect(pkg.author.name).toBe(`O'Brien & "Co" $HOME`);
    expect(tree.read('typegen/src/main.tsp', 'utf-8')).toContain(
      `name: "O'Brien & \\"Co\\" $HOME"`,
    );
  });

  it('supports a kebab-case namespace and rejects one starting with a digit', async () => {
    await initTypegenGenerator(tree, { ...options, repoNamespace: 'my-ns' });
    expect(tree.read('typegen/src/orval.config.ts', 'utf-8')).toContain("'my-ns': {");
    expect(tree.read('typegen/src/orval.config.spec.ts', 'utf-8')).toContain("config['my-ns']");
    expect(tree.read('typegen/Makefile', 'utf-8')).toContain('src/my_ns_pytypes/models.py');

    await expect(
      initTypegenGenerator(createTreeWithEmptyWorkspace(), { ...options, repoNamespace: '1ns' }),
    ).rejects.toThrow('starts with a letter');
  });

  it('canonicalises the license and uses the author options in package.json', async () => {
    await initTypegenGenerator(tree, { ...options, license: 'mit or apache-2.0' });
    const pkg = JSON.parse(tree.read('typegen/package.json', 'utf-8') ?? '{}');
    expect(pkg.license).toBe('MIT OR Apache-2.0');
    expect(pkg.author).toEqual({ name: 'Test Author', email: 'test@example.com' });
  });
});
