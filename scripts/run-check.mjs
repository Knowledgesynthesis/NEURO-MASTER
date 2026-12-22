import { build } from 'esbuild';
import path from 'path';
await build({ entryPoints: ['scripts/check-content.ts'], bundle: true, platform: 'node', format: 'esm', outfile: 'node_modules/.cache/check-content.mjs', alias: { '@': path.resolve('src') }, logLevel: 'error' });
