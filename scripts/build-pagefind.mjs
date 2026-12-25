import fs from 'node:fs';
import path from 'node:path';
import * as pagefind from 'pagefind';

const root = process.cwd();
const candidates = [
  path.join(root, '.vercel', 'output', 'static'),
  path.join(root, 'dist', 'client'),
  path.join(root, 'dist'),
];

const primaryDir = candidates.find((dir) => fs.existsSync(path.join(dir, 'index.html')));
if (!primaryDir) {
  console.error('✗ pagefind: could not find built static directory (checked .vercel/output/static, dist/client, dist)');
  process.exit(1);
}

const outDir = path.join(primaryDir, 'pagefind');
fs.rmSync(outDir, { recursive: true, force: true });

const { index, errors } = await pagefind.createIndex();
if (!index || (errors && errors.length > 0)) {
  console.error('✗ pagefind createIndex failed:', errors);
  process.exit(1);
}

const addRes = await index.addDirectory({ path: primaryDir });
if (addRes.errors && addRes.errors.length > 0) {
  console.error('✗ pagefind addDirectory errors:', addRes.errors);
  await pagefind.close();
  process.exit(1);
}

const writeRes = await index.writeFiles({ outputPath: outDir });
if (writeRes.errors && writeRes.errors.length > 0) {
  console.error('✗ pagefind writeFiles errors:', writeRes.errors);
  await pagefind.close();
  process.exit(1);
}

await pagefind.close();

if (!addRes.page_count || addRes.page_count <= 0) {
  console.error('✗ pagefind: indexed 0 pages');
  process.exit(1);
}

const relOut = path.relative(root, outDir).replace(/\\/g, '/');
console.log(`✓ pagefind: indexed ${addRes.page_count} pages -> ${relOut}`);

// Mirror into dist/client/pagefind if distinct so `astro preview` also serves full-text search
const distClient = path.join(root, 'dist', 'client');
if (path.resolve(distClient) !== path.resolve(primaryDir) && fs.existsSync(distClient)) {
  const mirrorOut = path.join(distClient, 'pagefind');
  fs.rmSync(mirrorOut, { recursive: true, force: true });
  fs.cpSync(outDir, mirrorOut, { recursive: true });
  console.log('✓ pagefind: mirrored index -> dist/client/pagefind');
}
