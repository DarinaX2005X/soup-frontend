// Packs dist/ into dist.zip with index.html at the root of the archive (no parent folder).
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';
import { zipSync } from 'fflate';

export function zipFolder(folder, target) {
  const files = {};
  for (const entry of readdirSync(folder, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const path = join(entry.parentPath, entry.name);
    files[relative(folder, path).split('\\').join('/')] = readFileSync(path);
  }
  if (!files['index.html']) throw new Error(`${folder} has no index.html`);
  writeFileSync(target, zipSync(files, { level: 9 }));
  return Object.keys(files).length;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const count = zipFolder('dist', 'dist.zip');
  console.log(`dist.zip: ${count} files`);
}
