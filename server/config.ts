import 'dotenv/config';
import { z } from 'zod';

const booleanFromString = (defaultValue: 'true' | 'false') => z
  .enum(['true', 'false'])
  .default(defaultValue)
  .transform((value) => value === 'true');

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z.string().min(1).default('postgresql://campusconnect:campusconnect@localhost:5432/campusconnect'),
  JWT_SECRET: z.string().min(32).default('development-only-secret-change-me-now'),
  COOKIE_SECURE: booleanFromString('false'),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),
  STORAGE_DRIVER: z.enum(['local', 's3']).default('local'),
  UPLOAD_DIR: z.string().default('uploads'),
  AWS_REGION: z.string().default('ap-south-1'),
  AWS_S3_BUCKET: z.string().optional(),
  AWS_ACCESS_KEY_ID: z.string().optional(),
  AWS_SECRET_ACCESS_KEY: z.string().optional(),
  SEED_DEMO_DATA: booleanFromString('true'),
});

const parsed = schema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment configuration', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

if (parsed.data.NODE_ENV === 'production' && parsed.data.JWT_SECRET === 'development-only-secret-change-me-now') {
  console.error('JWT_SECRET must be changed in production.');
  process.exit(1);
}

if (parsed.data.STORAGE_DRIVER === 's3' && !parsed.data.AWS_S3_BUCKET) {
  console.error('AWS_S3_BUCKET is required when STORAGE_DRIVER=s3.');
  process.exit(1);
}

export const config = parsed.data;
