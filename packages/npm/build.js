import { execSync } from 'node:child_process';
import { rmSync, existsSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';

const distDir = resolve(import.meta.dirname, 'dist');

console.log('Building pak-geodata NPM package...');

if (existsSync(distDir)) {
  rmSync(distDir, { recursive: true, force: true });
}

// 1. Compile ESM and TypeScript declarations
console.log('1. Compiling TypeScript declarations and ESM...');
execSync('npx tsc', { cwd: import.meta.dirname, stdio: 'inherit' });

// 2. Compile CommonJS bundle for root entry point
console.log('2. Compiling CommonJS distribution bundle...');
execSync(
  'npx esbuild src/index.ts --bundle --platform=node --format=cjs --outfile=dist/index.cjs',
  { cwd: import.meta.dirname, stdio: 'inherit' }
);

// 3. Compile CommonJS bundle for hierarchy subpath
console.log('3. Compiling CommonJS hierarchy subpath bundle...');
execSync(
  'npx esbuild src/hierarchy.ts --bundle --platform=node --format=cjs --outfile=dist/hierarchy.cjs',
  { cwd: import.meta.dirname, stdio: 'inherit' }
);

// 4. Compile CommonJS bundle for institutions subpath
console.log('4. Compiling CommonJS institutions subpath bundle...');
execSync(
  'npx esbuild src/institutions.ts --bundle --platform=node --format=cjs --outfile=dist/institutions.cjs',
  { cwd: import.meta.dirname, stdio: 'inherit' }
);

// 5. Compile CommonJS bundles for subpath areas
console.log('5. Compiling CommonJS subpath areas...');
const areasDir = resolve(import.meta.dirname, 'src/areas');
const areaFiles = existsSync(areasDir)
  ? readdirSync(areasDir)
      .filter((file) => file.endsWith('.ts') && !file.endsWith('.d.ts'))
      .map((file) => `src/areas/${file}`)
  : [];

if (areaFiles.length > 0) {
  execSync(
    `npx esbuild ${areaFiles.join(' ')} --bundle --platform=node --format=cjs --outdir=dist/areas --out-extension:.js=.cjs`,
    { cwd: import.meta.dirname, stdio: 'inherit' }
  );
}

console.log('✔ Build completed successfully.');
