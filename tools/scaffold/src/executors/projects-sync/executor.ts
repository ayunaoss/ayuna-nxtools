import type { ExecutorContext } from '@nx/devkit';
import { syncGoWork, syncPnpmWorkspace, syncPyProjectToml } from '../../utils.js';

// Like workspace-sync, but only registers missing projects in go.work, pyproject.toml and
// pnpm-workspace.yaml: no dependency resolution, clean, install or build (no syncRoot).
export default async function projectsSyncExecutor(
  _options: Record<string, never>,
  context: ExecutorContext,
): Promise<{ success: boolean }> {
  const root = context.root;
  const goOk = syncGoWork(root);
  const pyOk = syncPyProjectToml(root);
  const tsOk = syncPnpmWorkspace(root);

  return { success: goOk && pyOk && tsOk };
}
