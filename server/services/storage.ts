import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { config } from '../config.js';

let s3Client: S3Client | undefined;

function getS3Client(): S3Client {
  if (!s3Client) {
    s3Client = new S3Client({ region: config.AWS_REGION });
  }
  return s3Client;
}

export async function storeFile(key: string, body: Buffer, contentType: string): Promise<string> {
  if (config.STORAGE_DRIVER === 's3') {
    await getS3Client().send(new PutObjectCommand({
      Bucket: config.AWS_S3_BUCKET,
      Key: key,
      Body: body,
      ContentType: contentType,
      ServerSideEncryption: 'AES256',
    }));
    return `s3://${config.AWS_S3_BUCKET}/${key}`;
  }

  const path = resolve(config.UPLOAD_DIR, key);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, body);
  return path;
}

export async function readStoredFile(key: string): Promise<Buffer> {
  if (config.STORAGE_DRIVER === 's3') {
    const response = await getS3Client().send(new GetObjectCommand({ Bucket: config.AWS_S3_BUCKET, Key: key }));
    if (!response.Body) throw new Error('Stored file has no content.');
    return Buffer.from(await response.Body.transformToByteArray());
  }
  const base = resolve(config.UPLOAD_DIR);
  const path = resolve(base, key);
  if (!path.startsWith(`${base}/`) && !path.startsWith(`${base}\\`)) throw new Error('Invalid storage key.');
  return readFile(path);
}

export async function deleteStoredFile(key: string): Promise<void> {
  if (config.STORAGE_DRIVER === 's3') {
    await getS3Client().send(new DeleteObjectCommand({ Bucket: config.AWS_S3_BUCKET, Key: key }));
    return;
  }
  const base = resolve(config.UPLOAD_DIR);
  const path = resolve(base, key);
  if (!path.startsWith(`${base}/`) && !path.startsWith(`${base}\\`)) throw new Error('Invalid storage key.');
  await unlink(path).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== 'ENOENT') throw error;
  });
}
