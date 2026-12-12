import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import { z } from 'zod';

const envPath = path.resolve(process.cwd(), '.env');
if (fs.existsSync(envPath)) {
  const parsedDotEnv = dotenv.parse(fs.readFileSync(envPath, 'utf-8'));
  for (const [key, value] of Object.entries(parsedDotEnv)) {
    if (value.trim().length > 0 || !(key in process.env)) {
      process.env[key] = value;
    }
  }
}

const optionalNonEmpty = (value: string | undefined): string | undefined => {
  const trimmed = value?.trim();
  return trimmed && trimmed.length > 0 ? trimmed : undefined;
};

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  AI_PROVIDER: z.enum(['gemini', 'groq']).default('gemini'),
  GEMINI_API_KEY: z.string().trim().optional().default(''),
  GEMINI_MODEL: z.string().trim().min(1).default('gemini-4-hydrogen'),
  GROQ_API_KEY: z.string().trim().optional().default(''),
  GROQ_MODEL: z.string().trim().min(1).default('openai/gpt-oss-120b'),
  AI_REQUEST_TIMEOUT_MS: z.coerce.number().int().min(1000).max(120000).default(25000),
});

export const serverConfig = envSchema.parse({
  NODE_ENV: optionalNonEmpty(process.env.NODE_ENV),
  PORT: optionalNonEmpty(process.env.PORT),
  AI_PROVIDER: optionalNonEmpty(process.env.AI_PROVIDER),
  GEMINI_API_KEY: process.env.GEMINI_API_KEY,
  GEMINI_MODEL: optionalNonEmpty(process.env.GEMINI_MODEL),
  GROQ_API_KEY: process.env.GROQ_API_KEY,
  GROQ_MODEL: optionalNonEmpty(process.env.GROQ_MODEL),
  AI_REQUEST_TIMEOUT_MS: optionalNonEmpty(process.env.AI_REQUEST_TIMEOUT_MS),
});

