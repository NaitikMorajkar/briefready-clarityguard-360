import { GoogleGenAI, Type, type Schema } from '@google/genai';
import { serverConfig } from '../config.ts';

export type JsonSchemaType =
  | 'STRING'
  | 'NUMBER'
  | 'INTEGER'
  | 'BOOLEAN'
  | 'ARRAY'
  | 'OBJECT';

export interface JsonSchemaDefinition {
  type: JsonSchemaType;
  description?: string;
  enum?: string[];
  nullable?: boolean;
  items?: JsonSchemaDefinition;
  properties?: Record<string, JsonSchemaDefinition>;
  required?: string[];
}

export interface StructuredJsonGenerationRequest {
  systemInstruction: string;
  userPrompt: string;
  responseSchema: JsonSchemaDefinition;
  timeoutMs?: number;
  signal?: AbortSignal;
}

export interface StructuredJsonGenerationResponse {
  rawText: string;
  provider: string;
  model: string;
}

export interface AIProvider {
  readonly name: string;
  readonly model: string;
  generateStructuredJson(
    request: StructuredJsonGenerationRequest
  ): Promise<StructuredJsonGenerationResponse>;
}

export type AIProviderErrorCode =
  | 'MISSING_API_KEY'
  | 'INVALID_API_KEY'
  | 'MODEL_NOT_FOUND'
  | 'RATE_LIMITED'
  | 'PROVIDER_UNAVAILABLE'
  | 'TIMEOUT'
  | 'INVALID_RESPONSE'
  | 'PROVIDER_ERROR';

export class AIProviderError extends Error {
  readonly code: AIProviderErrorCode;
  readonly statusCode: number;
  readonly provider: string;
  readonly retryable: boolean;

  constructor(options: {
    code: AIProviderErrorCode;
    message: string;
    statusCode: number;
    provider: string;
    retryable?: boolean;
  }) {
    super(options.message);
    this.name = 'AIProviderError';
    this.code = options.code;
    this.statusCode = options.statusCode;
    this.provider = options.provider;
    this.retryable = options.retryable ?? false;
  }
}

export interface GeminiClientLike {
  models: {
    generateContent(params: {
      model: string;
      contents: string;
      config?: {
        systemInstruction?: string;
        responseMimeType?: string;
        responseSchema?: Schema;
        abortSignal?: AbortSignal;
      };
    }): Promise<{ text?: string | undefined }>;
  };
}

export interface GeminiProviderOptions {
  apiKey?: string;
  model?: string;
  defaultTimeoutMs?: number;
  clientFactory?: (apiKey: string) => GeminiClientLike;
}

const GEMINI_TYPE_MAP: Record<JsonSchemaType, Type> = {
  STRING: Type.STRING,
  NUMBER: Type.NUMBER,
  INTEGER: Type.INTEGER,
  BOOLEAN: Type.BOOLEAN,
  ARRAY: Type.ARRAY,
  OBJECT: Type.OBJECT,
};

function toGeminiSchema(definition: JsonSchemaDefinition): Schema {
  const schema: Schema = {
    type: GEMINI_TYPE_MAP[definition.type],
  };

  if (definition.description !== undefined) {
    schema.description = definition.description;
  }
  if (definition.enum !== undefined) {
    schema.enum = definition.enum;
  }
  if (definition.nullable !== undefined) {
    schema.nullable = definition.nullable;
  }
  if (definition.items !== undefined) {
    schema.items = toGeminiSchema(definition.items);
  }
  if (definition.properties !== undefined) {
    const mappedProps: Record<string, Schema> = {};
    for (const [key, propDef] of Object.entries(definition.properties)) {
      mappedProps[key] = toGeminiSchema(propDef);
    }
    schema.properties = mappedProps;
  }
  if (definition.required !== undefined) {
    schema.required = definition.required;
  }

  return schema;
}

function redactSecrets(text: string, extraSecret?: string): string {
  let sanitized = text
    .replace(/AIza[0-9A-Za-z\-_]{10,}/g, '[REDACTED_KEY]')
    .replace(/AQ\.[0-9A-Za-z\-_]{10,}/g, '[REDACTED_KEY]')
    .replace(/gsk_[0-9A-Za-z\-_]{10,}/g, '[REDACTED_KEY]')
    .replace(/sk-[0-9A-Za-z\-_]{10,}/g, '[REDACTED_KEY]')
    .replace(/Bearer\s+[0-9A-Za-z\-_.]{10,}/gi, 'Bearer [REDACTED]');

  if (extraSecret && extraSecret.length >= 6) {
    sanitized = sanitized.split(extraSecret).join('[REDACTED_KEY]');
  }

  return sanitized;
}

function getNumericStatus(err: unknown): number | undefined {
  if (typeof err === 'object' && err !== null && 'status' in err) {
    const status = (err as { status?: unknown }).status;
    if (typeof status === 'number') {
      return status;
    }
  }
  return undefined;
}

function classifyProviderError(
  err: unknown,
  providerName: string,
  extraSecret?: string
): AIProviderError {
  if (err instanceof AIProviderError) {
    return err;
  }

  const label = providerName === 'groq' ? 'Groq' : 'Gemini';
  const envKeyVar = providerName === 'groq' ? 'GROQ_API_KEY' : 'GEMINI_API_KEY';
  const rawMessage = err instanceof Error ? err.message : String(err);
  const safeMessage = redactSecrets(rawMessage, extraSecret);
  const lower = safeMessage.toLowerCase();
  const status = getNumericStatus(err);

  if (
    err instanceof Error &&
    (err.name === 'AbortError' || lower.includes('timed out') || lower.includes('timeout'))
  ) {
    return new AIProviderError({
      code: 'TIMEOUT',
      message: `${label} request timed out before returning a response.`,
      statusCode: 504,
      provider: providerName,
      retryable: true,
    });
  }

  if (
    status === 401 ||
    status === 403 ||
    lower.includes('api_key_invalid') ||
    lower.includes('api key not valid') ||
    lower.includes('invalid api key') ||
    lower.includes('invalid_api_key') ||
    lower.includes('permission_denied') ||
    lower.includes('unauthorized')
  ) {
    return new AIProviderError({
      code: 'INVALID_API_KEY',
      message: `${label} API authentication failed. Verify the server ${envKeyVar}.`,
      statusCode: 401,
      provider: providerName,
      retryable: false,
    });
  }

  if (
    status === 404 ||
    lower.includes('model_not_found') ||
    lower.includes('model not found') ||
    lower.includes('model_decommissioned') ||
    lower.includes('decommissioned') ||
    (lower.includes('models/') && lower.includes('not found')) ||
    lower.includes('does not exist') ||
    lower.includes('is not found')
  ) {
    return new AIProviderError({
      code: 'MODEL_NOT_FOUND',
      message: 'Configured AI model was not found or is unavailable on the provider.',
      statusCode: 404,
      provider: providerName,
      retryable: false,
    });
  }

  if (
    status === 429 ||
    lower.includes('resource_exhausted') ||
    lower.includes('rate limit') ||
    lower.includes('rate_limit') ||
    lower.includes('too many requests') ||
    lower.includes('quota')
  ) {
    return new AIProviderError({
      code: 'RATE_LIMITED',
      message: `${label} API rate limit or quota exceeded. Please retry shortly.`,
      statusCode: 429,
      provider: providerName,
      retryable: true,
    });
  }

  if (
    status === 500 ||
    status === 502 ||
    status === 503 ||
    lower.includes('unavailable') ||
    lower.includes('econnrefused') ||
    lower.includes('enotfound') ||
    lower.includes('fetch failed') ||
    lower.includes('network')
  ) {
    return new AIProviderError({
      code: 'PROVIDER_UNAVAILABLE',
      message: `${label} service is currently unavailable.`,
      statusCode: 503,
      provider: providerName,
      retryable: true,
    });
  }

  return new AIProviderError({
    code: 'PROVIDER_ERROR',
    message: `${label} request failed: ${safeMessage || 'Unexpected provider error.'}`,
    statusCode: 502,
    provider: providerName,
    retryable: false,
  });
}

function createDefaultGeminiClient(apiKey: string): GeminiClientLike {
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export class GeminiProvider implements AIProvider {
  readonly name = 'gemini';
  readonly model: string;
  private readonly apiKey: string;
  private readonly defaultTimeoutMs: number;
  private readonly clientFactory: (apiKey: string) => GeminiClientLike;

  constructor(options: GeminiProviderOptions = {}) {
    this.apiKey = (options.apiKey ?? serverConfig.GEMINI_API_KEY).trim();
    this.model = options.model ?? serverConfig.GEMINI_MODEL;
    this.defaultTimeoutMs = options.defaultTimeoutMs ?? serverConfig.AI_REQUEST_TIMEOUT_MS;
    this.clientFactory = options.clientFactory ?? createDefaultGeminiClient;
  }

  async generateStructuredJson(
    request: StructuredJsonGenerationRequest
  ): Promise<StructuredJsonGenerationResponse> {
    if (!this.apiKey) {
      throw new AIProviderError({
        code: 'MISSING_API_KEY',
        message: 'Server GEMINI_API_KEY is not configured.',
        statusCode: 503,
        provider: this.name,
        retryable: false,
      });
    }

    const timeoutMs = request.timeoutMs ?? this.defaultTimeoutMs;
    const timeoutController = new AbortController();

    const onCallerAbort = () => {
      timeoutController.abort(request.signal?.reason ?? new Error('Request aborted'));
    };

    if (request.signal) {
      if (request.signal.aborted) {
        throw new AIProviderError({
          code: 'TIMEOUT',
          message: 'Request was aborted before contacting Gemini.',
          statusCode: 504,
          provider: this.name,
          retryable: true,
        });
      }
      request.signal.addEventListener('abort', onCallerAbort, { once: true });
    }

    let timeoutTimer: ReturnType<typeof setTimeout> | undefined;

    const timeoutPromise = new Promise<never>((_, reject) => {
      timeoutTimer = setTimeout(() => {
        const timeoutErr = new Error(`Gemini request timed out after ${timeoutMs}ms`);
        timeoutErr.name = 'AbortError';
        timeoutController.abort(timeoutErr);
        reject(timeoutErr);
      }, timeoutMs);
    });

    try {
      const client = this.clientFactory(this.apiKey);
      const generationPromise = client.models.generateContent({
        model: this.model,
        contents: request.userPrompt,
        config: {
          systemInstruction: request.systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: toGeminiSchema(request.responseSchema),
          abortSignal: timeoutController.signal,
        },
      });

      const response = await Promise.race([generationPromise, timeoutPromise]);
      const rawText = typeof response?.text === 'string' ? response.text.trim() : '';

      if (!rawText) {
        throw new AIProviderError({
          code: 'INVALID_RESPONSE',
          message: 'Gemini returned an empty response body.',
          statusCode: 502,
          provider: this.name,
          retryable: true,
        });
      }

      return {
        rawText,
        provider: this.name,
        model: this.model,
      };
    } catch (err) {
      throw classifyProviderError(err, this.name, this.apiKey);
    } finally {
      if (timeoutTimer !== undefined) {
        clearTimeout(timeoutTimer);
      }
      if (request.signal) {
        request.signal.removeEventListener('abort', onCallerAbort);
      }
    }
  }
}

export interface GroqProviderOptions {
  apiKey?: string;
  model?: string;
  baseUrl?: string;
  defaultTimeoutMs?: number;
  fetchFn?: typeof fetch;
}

const DEFAULT_GROQ_API_URL = 'https://api.groq.com/openai/v1/chat/completions';

function extractOpenAICompatibleMessageText(
  message:
    | {
        content?: unknown;
        parsed?: unknown;
      }
    | undefined
): string {
  if (!message) {
    return '';
  }

  const content = message.content;

  if (typeof content === 'string') {
    const trimmed = content.trim();
    if (trimmed.length > 0) {
      return trimmed;
    }
  } else if (Array.isArray(content)) {
    const textParts: string[] = [];
    for (const part of content) {
      if (typeof part === 'string') {
        textParts.push(part);
      } else if (typeof part === 'object' && part !== null) {
        const record = part as { type?: unknown; text?: unknown; content?: unknown };
        if (record.type === 'reasoning' || record.type === 'thinking') {
          continue;
        }
        if (typeof record.text === 'string') {
          textParts.push(record.text);
        } else if (typeof record.content === 'string') {
          textParts.push(record.content);
        }
      }
    }
    const joined = textParts.join('\n').trim();
    if (joined.length > 0) {
      return joined;
    }
  } else if (typeof content === 'object' && content !== null) {
    return JSON.stringify(content);
  }

  if (typeof message.parsed === 'string') {
    return message.parsed.trim();
  }
  if (typeof message.parsed === 'object' && message.parsed !== null) {
    return JSON.stringify(message.parsed);
  }

  return '';
}

export class GroqProvider implements AIProvider {
  readonly name = 'groq';
  readonly model: string;
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly defaultTimeoutMs: number;
  private readonly fetchFn: typeof fetch;

  constructor(options: GroqProviderOptions = {}) {
    this.apiKey = (options.apiKey ?? serverConfig.GROQ_API_KEY).trim();
    this.model = options.model ?? serverConfig.GROQ_MODEL;
    this.baseUrl = options.baseUrl ?? DEFAULT_GROQ_API_URL;
    this.defaultTimeoutMs = options.defaultTimeoutMs ?? serverConfig.AI_REQUEST_TIMEOUT_MS;
    this.fetchFn = options.fetchFn ?? fetch;
  }

  async generateStructuredJson(
    request: StructuredJsonGenerationRequest
  ): Promise<StructuredJsonGenerationResponse> {
    if (!this.apiKey) {
      throw new AIProviderError({
        code: 'MISSING_API_KEY',
        message: 'Server GROQ_API_KEY is not configured.',
        statusCode: 503,
        provider: this.name,
        retryable: false,
      });
    }

    const timeoutMs = request.timeoutMs ?? this.defaultTimeoutMs;
    const timeoutController = new AbortController();

    const onCallerAbort = () => {
      timeoutController.abort(request.signal?.reason ?? new Error('Request aborted'));
    };

    if (request.signal) {
      if (request.signal.aborted) {
        throw new AIProviderError({
          code: 'TIMEOUT',
          message: 'Request was aborted before contacting Groq.',
          statusCode: 504,
          provider: this.name,
          retryable: true,
        });
      }
      request.signal.addEventListener('abort', onCallerAbort, { once: true });
    }

    let timeoutTimer: ReturnType<typeof setTimeout> | undefined;

    const timeoutPromise = new Promise<never>((_, reject) => {
      timeoutTimer = setTimeout(() => {
        const timeoutErr = new Error(`Groq request timed out after ${timeoutMs}ms`);
        timeoutErr.name = 'AbortError';
        timeoutController.abort(timeoutErr);
        reject(timeoutErr);
      }, timeoutMs);
    });

    try {
      const systemContent = [
        request.systemInstruction,
        '',
        'You MUST return a single flat JSON object conforming strictly to this schema (no markdown code fences, no outer wrapper key such as "extraction" or "result", and include all 7 top-level arrays even when empty):',
        JSON.stringify(request.responseSchema),
      ].join('\n');

      const fetchPromise = this.fetchFn(this.baseUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify({
          model: this.model,
          temperature: 0,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: systemContent },
            { role: 'user', content: request.userPrompt },
          ],
        }),
        signal: timeoutController.signal,
      });

      const response = await Promise.race([fetchPromise, timeoutPromise]);

      if (!response.ok) {
        let errorDetail = `HTTP ${response.status}`;
        try {
          const errorJson = (await response.json()) as {
            error?: { message?: string; code?: string };
            message?: string;
          };
          const msg = errorJson?.error?.message ?? errorJson?.message;
          if (typeof msg === 'string' && msg.trim().length > 0) {
            errorDetail = msg.trim();
          }
        } catch {
          // Ignore unparseable upstream error payloads
        }

        const httpErr = new Error(errorDetail) as Error & { status?: number };
        httpErr.status = response.status;
        throw httpErr;
      }

      let payload: unknown;
      try {
        payload = await response.json();
      } catch {
        throw new AIProviderError({
          code: 'INVALID_RESPONSE',
          message: 'Groq returned a non-JSON response payload.',
          statusCode: 502,
          provider: this.name,
          retryable: true,
        });
      }

      const firstMessage = (
        payload as {
          choices?: Array<{
            message?: {
              content?: unknown;
              parsed?: unknown;
              refusal?: unknown;
            };
          }>;
        }
      )?.choices?.[0]?.message;

      const rawText = extractOpenAICompatibleMessageText(firstMessage);

      if (!rawText) {
        const refusal =
          typeof firstMessage?.refusal === 'string' &&
          firstMessage.refusal.trim().length > 0
            ? redactSecrets(firstMessage.refusal.trim(), this.apiKey)
            : '';

        throw new AIProviderError({
          code: 'INVALID_RESPONSE',
          message: refusal
            ? `Groq refused to complete structured extraction: ${refusal}`
            : 'Groq returned an empty response body.',
          statusCode: 502,
          provider: this.name,
          retryable: !refusal,
        });
      }

      return {
        rawText,
        provider: this.name,
        model: this.model,
      };
    } catch (err) {
      throw classifyProviderError(err, this.name, this.apiKey);
    } finally {
      if (timeoutTimer !== undefined) {
        clearTimeout(timeoutTimer);
      }
      if (request.signal) {
        request.signal.removeEventListener('abort', onCallerAbort);
      }
    }
  }
}

export function createConfiguredAIProvider(
  providerOverride?: 'gemini' | 'groq'
): AIProvider {
  const selected = providerOverride ?? serverConfig.AI_PROVIDER;
  switch (selected) {
    case 'groq':
      return new GroqProvider();
    case 'gemini':
    default:
      return new GeminiProvider();
  }
}

