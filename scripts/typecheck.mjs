#!/usr/bin/env node
// Worktree-safe TypeScript checker (`npm run check`): resolves local `./node_modules/.bin/tsc`
// first, then falls back to the primary git checkout's `node_modules/.bin/tsc` via `--git-common-dir`
// so isolated git worktrees run `npm run verify` offline without reinstalling node_modules.
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const binName = process.platform === "win32" ? "tsc.cmd" : "tsc";

function resolveTsc() {
  const localBin = path.join(repoRoot, "node_modules", ".bin", binName);
  if (existsSync(localBin)) return localBin;

  try {
    const commonGitDir = execFileSync(
      "git",
      ["-C", repoRoot, "rev-parse", "--path-format=absolute", "--git-common-dir"],
      { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] },
    ).trim();
    if (commonGitDir) {
      const primaryBin = path.join(path.dirname(commonGitDir), "node_modules", ".bin", binName);
      if (existsSync(primaryBin)) return primaryBin;
    }
  } catch {
    // Not a git checkout or git unavailable; fall back to PATH
  }
  return binName;
}

const tscBin = resolveTsc();
const extraArgs = process.argv.slice(2);
const args = extraArgs.length > 0 ? extraArgs : ["--noEmit"];
const res = spawnSync(tscBin, args, {
  cwd: repoRoot,
  stdio: "inherit",
  shell: process.platform === "win32",
});
if (res.error) {
  console.error(`[typecheck] Failed to execute ${tscBin}: ${res.error.message}`);
  process.exit(127);
}
process.exit(res.status ?? 1);
