import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ExecutorContext } from '@nx/devkit';

import projectsSyncExecutor from './executor.js';

describe('projects-sync executor', () => {
  let root: string;

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'projects-sync-'));
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it('registers missing projects without installing or building', async () => {
    writeFileSync(join(root, 'go.work'), 'go 1.27.0\n');
    writeFileSync(join(root, 'pnpm-workspace.yaml'), 'packages: []\n');
    mkdirSync(join(root, 'libs/go/core-lib'), { recursive: true });
    writeFileSync(join(root, 'libs/go/core-lib/go.mod'), 'module example.com/core-lib\n');
    mkdirSync(join(root, 'libs/ts/acme-lib'), { recursive: true });
    writeFileSync(join(root, 'libs/ts/acme-lib/package.json'), '{}');

    const result = await projectsSyncExecutor({}, { root } as ExecutorContext);

    expect(result).toEqual({ success: true });
    expect(readFileSync(join(root, 'go.work'), 'utf-8')).toContain('./libs/go/core-lib');
    expect(readFileSync(join(root, 'pnpm-workspace.yaml'), 'utf-8')).toContain('libs/ts/acme-lib');
  });
});
