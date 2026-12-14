import { goDocSummary, goPackageName, isSpdxExpression, pyProjectLicenseLines } from './utils.js';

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
});

describe('goDocSummary', () => {
  it('makes one sentence without a trailing period', () => {
    expect(goDocSummary('  My  sample\nlibrary. ')).toBe('My sample library');
  });
});

describe('license helpers', () => {
  it('recognises SPDX expressions', () => {
    expect(isSpdxExpression('MIT')).toBe(true);
    expect(isSpdxExpression('Apache-2.0 OR MIT')).toBe(true);
    expect(isSpdxExpression('Refer to LICENSE file')).toBe(false);
  });

  it('writes PEP 639 lines', () => {
    expect(pyProjectLicenseLines('MIT', true)).toBe('license = "MIT"\nlicense-files = ["LICENSE"]');
    expect(pyProjectLicenseLines('MIT', false)).toBe('license = "MIT"');
    expect(pyProjectLicenseLines('Refer to LICENSE file', false)).toBe('');
  });
});
