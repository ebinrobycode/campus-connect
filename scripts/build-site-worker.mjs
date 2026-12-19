import { existsSync } from 'node:fs';
import { cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';

const root = process.cwd();
const client = path.join(root, 'dist', 'client');
const template = await readFile(path.join(root, 'worker', 'admissions-worker.js'), 'utf8');
const assets = {};

async function collect(directory, prefix = '') {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const relative = path.posix.join(prefix, entry.name);
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) await collect(absolute, relative);
    else if (!entry.name.endsWith('.map') && entry.name !== '_redirects') {
      const extension = path.extname(entry.name).toLowerCase();
      const type = extension === '.html' ? 'text/html; charset=utf-8'
        : extension === '.css' ? 'text/css; charset=utf-8'
          : extension === '.js' ? 'text/javascript; charset=utf-8'
            : 'application/octet-stream';
      assets[`/${relative}`] = { type, body: await readFile(absolute, 'utf8') };
    }
  }
}

await collect(client);
await rm(path.join(root, 'dist', 'server'), { recursive: true, force: true });
await mkdir(path.join(root, 'dist', 'server'), { recursive: true });
await mkdir(path.join(root, 'dist', '.openai'), { recursive: true });
await writeFile(
  path.join(root, 'dist', 'server', 'index.js'),
  template.replace('__CAMPUSCONNECT_STATIC_ASSETS__', JSON.stringify(assets)),
);
// hosting.json carries the OpenAI Apps project id, so it is not committed.
// Keep your own copy at .openai/hosting.json to build a deployable bundle.
const hosting = path.join(root, '.openai', 'hosting.json');
if (existsSync(hosting)) {
  await cp(hosting, path.join(root, 'dist', '.openai', 'hosting.json'));
} else {
  console.warn('No .openai/hosting.json - building without OpenAI Apps hosting metadata.');
}
await cp(path.join(root, 'drizzle'), path.join(root, 'dist', '.openai', 'drizzle'), { recursive: true, force: true });
