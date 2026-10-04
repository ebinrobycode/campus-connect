import { cpSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const source = resolve('server/migrations');
const destination = resolve('dist/server/migrations');

mkdirSync(destination, { recursive: true });
cpSync(source, destination, { recursive: true });
