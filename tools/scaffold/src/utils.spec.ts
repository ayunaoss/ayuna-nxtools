import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createTreeWithEmptyWorkspace } from '@nx/devkit/testing';
import { load } from 'js-toml';
import {
  assertGoModulePrefix,
  canonicalSpdxExpression,
  copyRootLicense,
  dumpToml,
  goDocSummary,
  goPackageName,
  isSpdxExpression,
  packageJsonLicense,
  pyProjectLicenseLines,
  syncBufgen,
  textHelpers,
} from './utils.js';

describe('goPackageName', () => {
  it('keeps names that already are Go identifiers', () => {
    expect(goPackageName('gotypes')).toBe('gotypes');
    expect(goPackageName('_util')).toBe('_util');
    expect(goPackageName('lib2')).toBe('lib2');
  });

  it('derives an identifier from other names', () => {
    expect(goPackageName('core-lib')).toBe('corelib');
    expect(goPackageName('2fa-lib')).toBe('pkg2falib');
    expect(() => goPackageName('---')).toThrow();
  });

  it('avoids Go keywords', () => {
    expect(goPackageName('type')).toBe('typepkg');
    expect(goPackageName('go')).toBe('gopkg');
    expect(goPackageName('main')).toBe('mainpkg');
  });
});

describe('goDocSummary', () => {
  it('makes one sentence without a trailing period', () => {
    expect(goDocSummary('  My  sample\nlibrary ')).toBe('My sample library.');
    expect(goDocSummary('My sample library.')).toBe('My sample library.');
    expect(goDocSummary('Hi!')).toBe('Hi!');
    expect(goDocSummary(' ')).toBe('');
  });
});

describe('license helpers', () => {
  it('recognises SPDX expressions and canonicalises them', () => {
    expect(canonicalSpdxExpression('MIT')).toBe('MIT');
    expect(canonicalSpdxExpression('mit or apache-2.0')).toBe('MIT OR Apache-2.0');
    expect(canonicalSpdxExpression('(MIT OR Apache-2.0) AND BSD-3-Clause')).toBe(
      '(MIT OR Apache-2.0) AND BSD-3-Clause',
    );
    expect(canonicalSpdxExpression('GPL-2.0-or-later WITH Classpath-exception-2.0')).toBe(
      'GPL-2.0-or-later WITH Classpath-exception-2.0',
    );
    expect(canonicalSpdxExpression('LicenseRef-Proprietary')).toBe('LicenseRef-Proprietary');
    // Deprecated identifiers are still SPDX.
    expect(canonicalSpdxExpression('gpl-2.0+')).toBe('GPL-2.0+');
  });

  it('writes the canonical expression to package.json, other text as given', () => {
    expect(packageJsonLicense('mit')).toBe('MIT');
    expect(packageJsonLicense(' UNLICENSED ')).toBe('UNLICENSED');
    expect(packageJsonLicense('SEE LICENSE IN LICENSE.txt')).toBe('SEE LICENSE IN LICENSE.txt');
  });

  it('rejects anything that is not an SPDX expression', () => {
    for (const license of [
      'Refer to LICENSE file',
      'Proprietary',
      'UNLICENSED',
      'Apache2',
      'MIT OR',
      '(MIT',
      'MIT)',
      'MIT WITH MIT',
      '(MIT OR ISC) WITH Classpath-exception-2.0',
      '',
    ]) {
      expect(isSpdxExpression(license)).toBe(false);
    }
  });

  it('writes PEP 639 lines', () => {
    expect(pyProjectLicenseLines('mit', true)).toBe(
      'license = "MIT"\nlicense-files = ["LICENSE"]\n',
    );
    expect(pyProjectLicenseLines('MIT', false)).toBe('license = "MIT"\n');
    expect(pyProjectLicenseLines('Proprietary', false)).toBe('');
  });

  it('copies the root LICENSE only for the root package license', () => {
    const tree = createTreeWithEmptyWorkspace();
    tree.write('LICENSE', 'MIT License');
    tree.write('package.json', JSON.stringify({ name: 'root', license: 'MIT' }));

    expect(copyRootLicense(tree, 'libs/ts/a', 'Apache-2.0')).toBe(false);
    expect(tree.exists('libs/ts/a/LICENSE')).toBe(false);

    expect(copyRootLicense(tree, 'libs/ts/b', 'mit')).toBe(true);
    expect(tree.read('libs/ts/b/LICENSE', 'utf-8')).toBe('MIT License');
  });

  it('copies the root LICENSE when the root package declares no license', () => {
    const tree = createTreeWithEmptyWorkspace();
    tree.write('LICENSE', 'Some License');
    tree.write('package.json', JSON.stringify({ name: 'root' }));

    expect(copyRootLicense(tree, 'libs/py/a', 'Apache-2.0')).toBe(true);
    expect(copyRootLicense(tree, 'libs/py/a', 'Apache-2.0')).toBe(true);
  });

  it('reports no LICENSE without a root LICENSE', () => {
    const tree = createTreeWithEmptyWorkspace();
    expect(copyRootLicense(tree, 'libs/py/a', 'MIT')).toBe(false);
  });
});

describe('dumpToml', () => {
  it('writes long arrays one item per line and keeps short ones inline', () => {
    const data = {
      tool: {
        uv: {
          environments: [
            "sys_platform == 'darwin' and platform_machine == 'arm64'",
            "sys_platform == 'linux' and platform_machine == 'x86_64'",
          ],
          sources: { 'a, b': { workspace: true } },
          workspace: { members: ['libs/py/a'] },
        },
      },
    };
    const toml = dumpToml(data);
    expect(toml).toContain(
      `environments = [\n    "sys_platform == 'darwin' and platform_machine == 'arm64'",\n` +
        `    "sys_platform == 'linux' and platform_machine == 'x86_64'",\n]`,
    );
    expect(toml).toContain('members = ["libs/py/a"]');
    expect(load(toml)).toEqual(data);
  });
});

describe('textHelpers', () => {
  const text = `O'Brien & "Co" \\ $HOME \${x}`;

  it('escapes for JSON and TOML strings', () => {
    expect(JSON.parse(`"${textHelpers.quoted(text)}"`)).toBe(text);
  });

  it('escapes for TypeSpec strings, including interpolation', () => {
    const interpolation = `${'$'}{b}`;
    expect(textHelpers.typespec(`a ${interpolation}`)).toBe(`a \\${interpolation}`);
  });

  it('quotes one shell word for a Makefile recipe', () => {
    expect(textHelpers.shell(`O'Brien $HOME`)).toBe(`'O'\\''Brien $$HOME'`);
  });

  it('folds newlines and control characters into spaces for every context', () => {
    expect(textHelpers.shell('Ann\nBee\\')).toBe("'Ann Bee\\'");
    expect(textHelpers.typespec('A\u0001B\bC')).toBe('A B C');
    expect(textHelpers.quoted('a\u007fb\r\nc')).toBe('a b c');
  });

  it('validates Go module path prefixes', () => {
    expect(assertGoModulePrefix('github.com/acme/platform')).toBe('github.com/acme/platform');
    for (const prefix of ['', 'github.com/acme platform', 'Github.com/x', 'a/../b"', 'x\ny']) {
      expect(() => assertGoModulePrefix(prefix)).toThrow('Go module path prefix');
    }
  });

  it('escapes Python docstrings and folds lines', () => {
    expect(textHelpers.docstring('say "hi" \\o/')).toBe('say \\"hi\\" \\\\o/');
    expect(textHelpers.line(' a\n  b ')).toBe('a b');
  });
});

describe('syncBufgen', () => {
  let root: string;
  let commands: string[];
  const run = (command: string, cwd: string) => {
    commands.push(`${cwd.slice(root.length + 1)}: ${command}`);
  };
  const write = (path: string, content = '') => {
    mkdirSync(join(root, path, '..'), { recursive: true });
    writeFileSync(join(root, path), content);
  };

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'sync-bufgen-'));
    commands = [];
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it('skips a workspace without bufgen', () => {
    expect(syncBufgen(root, run)).toBe(true);
    expect(commands).toEqual([]);
  });

  it('resolves dependencies when buf.lock is missing, then generates', () => {
    write('bufgen/buf.yaml');
    write('bufgen/acme/v1/greeting.proto');
    write('bufgen/go/go.mod');

    expect(syncBufgen(root, run)).toBe(true);
    expect(commands).toEqual([
      'bufgen: buf dep update',
      'bufgen: buf generate',
      'bufgen/go: go mod tidy',
    ]);
  });

  it('keeps an existing buf.lock', () => {
    write('bufgen/buf.yaml');
    write('bufgen/buf.lock');
    write('bufgen/acme/v1/greeting.proto');

    syncBufgen(root, run);
    expect(commands).toEqual(['bufgen: buf generate']);
  });

  it('does nothing without .proto sources, even without buf.lock', () => {
    write('bufgen/buf.yaml');
    // Imported protos copied into generated or installed folders are not sources.
    write('bufgen/ts/node_modules/pkg/a.proto');
    write('bufgen/py/google/api/annotations.proto');

    syncBufgen(root, run);
    expect(commands).toEqual([]);
  });

  describe('when generation fails', () => {
    const failOn =
      (failing: string, writesLock = false) =>
      (command: string, cwd: string) => {
        run(command, cwd);
        if (writesLock && command === 'buf dep update') write('bufgen/buf.lock', 'version: v2\n');
        if (command === failing) throw new Error(`${failing} failed`);
      };

    beforeEach(() => {
      jest.spyOn(console, 'warn').mockImplementation(() => undefined);
      jest.spyOn(console, 'error').mockImplementation(() => undefined);
    });

    afterEach(() => {
      jest.restoreAllMocks();
    });

    it('fails without earlier generated code and drops an incomplete buf.lock', () => {
      write('bufgen/buf.yaml');
      write('bufgen/acme/v1/greeting.proto');

      expect(syncBufgen(root, failOn('buf dep update', true))).toBe(false);
      expect(existsSync(join(root, 'bufgen/buf.lock'))).toBe(false);
    });

    it('keeps a buf.lock that buf dep update completed', () => {
      write('bufgen/buf.yaml');
      write('bufgen/acme/v1/greeting.proto');

      expect(syncBufgen(root, failOn('buf generate', true))).toBe(false);
      expect(existsSync(join(root, 'bufgen/buf.lock'))).toBe(true);
    });

    it('keeps earlier generated code and goes on', () => {
      write('bufgen/buf.yaml');
      write('bufgen/buf.lock');
      write('bufgen/acme/v1/greeting.proto');
      write('bufgen/go/acme/v1/greeting.pb.go');

      expect(syncBufgen(root, failOn('buf generate'))).toBe(true);
      expect(existsSync(join(root, 'bufgen/buf.lock'))).toBe(true);
      expect(commands).toEqual(['bufgen: buf generate']);
    });
  });
});
