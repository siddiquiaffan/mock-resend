#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const builtCli = path.join(rootDir, 'dist', 'cli.mjs');
const srcCli = path.join(rootDir, 'src', 'cli.ts');

if (fs.existsSync(builtCli)) {
  await import(pathToFileURL(builtCli).href);
} else {
  const tsxBin = path.join(rootDir, 'node_modules', '.bin', 'tsx');
  const cmd = fs.existsSync(tsxBin) ? tsxBin : 'tsx';
  const result = spawnSync(cmd, [srcCli, ...process.argv.slice(2)], {
    stdio: 'inherit',
  });
  process.exit(result.status ?? 0);
}
