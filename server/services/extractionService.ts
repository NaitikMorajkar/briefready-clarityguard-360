import { z } from 'zod';
import {
  verifyExtractionEvidence,
  type EvidenceVerificationError,
  type ExtractedItem,
  type ExtractionCategory,
  type StructuredExtractionResult,
} from '../schemas/extraction.ts';
import {
  AIProviderError,
  createConfiguredAIProvider,
  type AIProvider,
  type JsonSchemaDefinition,
} from './aiProvider.ts';

export const extractionInputSchema = z.object({
  requestId: z.string().trim().min(1, 'requestId is required.'),
  projectName: z.string().trim().min(1, 'projectName is required.'),
  clientName: z.string().optional().default(''),
  originalRequest: z
    .string()
    .refine((value) => value.trim().length > 0, {
      message: 'originalRequest must not be empty.',
    }),
  additionalContext: z.string().optional(),
});

export type ExtractionServiceInput = z.input<typeof extractionInputSchema>;

export type ExtractionErrorCode =
  | 'INVALID_INPUT'
  | 'INVALID_JSON'
  | 'SCHEMA_VALIDATION_FAILED'
  | 'EVIDENCE_VERIFICATION_FAILED';

export class ExtractionError extends Error {
  readonly code: ExtractionErrorCode;
  readonly statusCode: number;
  readonly details: EvidenceVerificationError[];

  constructor(options: {
    code: ExtractionErrorCode;
    message: string;
    statusCode: number;
    details?: EvidenceVerificationError[];
  }) {
    super(options.message);
    this.name = 'ExtractionError';
    this.code = options.code;
    this.statusCode = options.statusCode;
    this.details = options.details ?? [];
  }
}

export interface ExtractionServiceOutput {
  extraction: StructuredExtractionResult;
  confirmedRequirements: ExtractedItem[];
  inferredSuggestions: ExtractedItem[];
  preservedOriginalRequest: string;
}

export interface ExtractProjectBriefOptions {
  provider?: AIProvider;
  timeoutMs?: number;
  signal?: AbortSignal;
}

function buildCategoryItemJsonSchema(
  category: ExtractionCategory
): JsonSchemaDefinition {
  return {
    type: 'OBJECT',
    properties: {
      id: { type: 'STRING', description: 'Unique short identifier such as FR-01.' },
      category: { type: 'STRING', enum: [category] },
      description: { type: 'STRING', description: 'Clear neutral requirement or observation.' },
      sourceQuote: {
        type: 'STRING',
        nullable: true,
        description:
          'Exact verbatim substring from the declared source, or null for inferred/missing items.',
      },
      sourceType: {
        type: 'STRING',
        enum: ['original_request', 'additional_context'],
        nullable: true,
        description: 'Exact source container holding sourceQuote, or null.',
      },
      epistemicStatus: {
        type: 'STRING',
        enum: ['explicit', 'inferred'],
      },
      confidence: {
        type: 'STRING',
        enum: ['high', 'medium', 'low'],
        nullable: true,
      },
    },
    required: [
      'id',
      'category',
      'description',
      'sourceQuote',
      'sourceType',
      'epistemicStatus',
      'confidence',
    ],
  };
}

const EXTRACTION_JSON_SCHEMA: JsonSchemaDefinition = {
  type: 'OBJECT',
  properties: {
    functionalRequirements: {
      type: 'ARRAY',
      items: buildCategoryItemJsonSchema('functional_requirement'),
    },
    nonFunctionalRequirements: {
      type: 'ARRAY',
      items: buildCategoryItemJsonSchema('non_functional_requirement'),
    },
    deliverables: {
      type: 'ARRAY',
      items: buildCategoryItemJsonSchema('deliverable'),
    },
    constraints: {
      type: 'ARRAY',
      items: buildCategoryItemJsonSchema('constraint'),
    },
    ambiguousStatements: {
      type: 'ARRAY',
      items: buildCategoryItemJsonSchema('ambiguous_statement'),
    },
    missingInformation: {
      type: 'ARRAY',
      items: buildCategoryItemJsonSchema('missing_information'),
    },
    sourceReferences: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          id: { type: 'STRING' },
          quote: { type: 'STRING' },
          sourceType: {
            type: 'STRING',
            enum: ['original_request', 'additional_context'],
          },
          itemIds: {
            type: 'ARRAY',
            items: { type: 'STRING' },
          },
        },
        required: ['id', 'quote', 'sourceType'],
      },
    },
  },
  required: [
    'functionalRequirements',
    'nonFunctionalRequirements',
    'deliverables',
    'constraints',
    'ambiguousStatements',
    'missingInformation',
    'sourceReferences',
  ],
};

const SYSTEM_INSTRUCTION = [
  'You are the ClarityGuard 360 requirements extraction engine for BriefReady.',
  'Analyze the project brief strictly into structured JSON matching the provided schema.',
  'Critical grounding rules:',
  '1. Every item marked epistemicStatus="explicit" MUST include a non-empty sourceQuote copied character-for-character (exact substring, exact capitalization and punctuation) from its declared sourceType ("original_request" or "additional_context").',
  '2. Never fabricate, paraphrase, normalize, or alter source quotations.',
  '3. Keep ORIGINAL_CLIENT_REQUEST ("original_request") and ADDITIONAL_CONTEXT ("additional_context") strictly separate.',
  '4. Never classify inferred ideas or assumptions as "explicit". Any implied need or suggestion must use epistemicStatus="inferred" (with sourceQuote=null and sourceType=null unless directly triggered by an exact quote).',
  '5. For missingInformation items, use epistemicStatus="inferred" and set sourceQuote=null and sourceType=null unless pointing to an exact triggering statement.',
  '6. Do not rewrite or summarize the original request itself.',
].join('\n');

function buildUserPrompt(input: {
  requestId: string;
  projectName: string;
  clientName: string;
  originalRequest: string;
  additionalContext?: string;
}): string {
  const sections = [
    `Request ID: ${input.requestId}`,
    `Project Name: ${input.projectName}`,
    `Client Name: ${input.clientName.trim() || 'Not specified'}`,
    '',
    '<ORIGINAL_CLIENT_REQUEST sourceType="original_request">',
    input.originalRequest,
    '</ORIGINAL_CLIENT_REQUEST>',
  ];

  if (typeof input.additionalContext === 'string' && input.additionalContext.length > 0) {
    sections.push(
      '',
      '<ADDITIONAL_CONTEXT sourceType="additional_context">',
      input.additionalContext,
      '</ADDITIONAL_CONTEXT>'
    );
  } else {
    sections.push(
      '',
      '<ADDITIONAL_CONTEXT sourceType="additional_context">',
      '(None provided)',
      '</ADDITIONAL_CONTEXT>'
    );
  }

  sections.push(
    '',
    'Return only valid JSON matching the schema. Use unique item IDs (e.g., FR-01, NFR-01, DEL-01, CON-01, AMB-01, GAP-01) and SRC-01..N for sourceReferences.'
  );

  return sections.join('\n');
}

function stripSurroundingThinkBlocks(text: string): string {
  return text.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
}

function tryParseJsonValue(candidate: string): unknown | undefined {
  let current: unknown;
  try {
    current = JSON.parse(candidate);
  } catch {
    return undefined;
  }

  // Unwrap double- or triple-stringified JSON payloads safely.
  for (let depth = 0; depth < 3 && typeof current === 'string'; depth += 1) {
    const nestedTrimmed = current.trim();
    if (!nestedTrimmed) {
      return undefined;
    }
    try {
      current = JSON.parse(nestedTrimmed);
    } catch {
      return current;
    }
  }

  return current;
}

function extractFirstJsonObjectSlice(text: string): string | null {
  const start = text.indexOf('{');
  if (start === -1) {
    return null;
  }

  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = start; i < text.length; i += 1) {
    const ch = text[i];

    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }

    if (ch === '"') {
      inString = true;
      continue;
    }

    if (ch === '{') {
      depth += 1;
    } else if (ch === '}') {
      depth -= 1;
      if (depth === 0) {
        return text.slice(start, i + 1);
      }
    }
  }

  return null;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const EXTRACTION_ARRAY_KEYS = [
  'functionalRequirements',
  'nonFunctionalRequirements',
  'deliverables',
  'constraints',
  'ambiguousStatements',
  'missingInformation',
  'sourceReferences',
] as const;

const CATEGORY_ARRAY_KEY_MAP: ReadonlyArray<
  readonly [
    key:
      | 'functionalRequirements'
      | 'nonFunctionalRequirements'
      | 'deliverables'
      | 'constraints'
      | 'ambiguousStatements'
      | 'missingInformation',
    category: ExtractionCategory,
  ]
> = [
  ['functionalRequirements', 'functional_requirement'],
  ['nonFunctionalRequirements', 'non_functional_requirement'],
  ['deliverables', 'deliverable'],
  ['constraints', 'constraint'],
  ['ambiguousStatements', 'ambiguous_statement'],
  ['missingInformation', 'missing_information'],
];

const NESTED_WRAPPER_KEYS = [
  'extraction',
  'result',
  'data',
  'output',
  'response',
  'payload',
] as const;

function parseProviderJson(rawText: string): Record<string, unknown> {
  const cleaned = stripSurroundingThinkBlocks(rawText.trim());
  const candidates: string[] = [];

  if (cleaned.length > 0) {
    candidates.push(cleaned);
  }

  const fenceRegex = /```(?:json)?\s*([\s\S]*?)\s*```/gi;
  let match: RegExpExecArray | null;
  while ((match = fenceRegex.exec(cleaned)) !== null) {
    const fencedContent = match[1].trim();
    if (fencedContent.length > 0) {
      candidates.push(fencedContent);
    }
  }

  const objectSlice = extractFirstJsonObjectSlice(cleaned);
  if (objectSlice) {
    candidates.push(objectSlice);
  }

  let parsedNonObject = false;

  for (const candidate of candidates) {
    const parsed = tryParseJsonValue(candidate);
    if (parsed === undefined) {
      continue;
    }
    if (!isPlainRecord(parsed)) {
      parsedNonObject = true;
      continue;
    }
    return parsed;
  }

  throw new ExtractionError({
    code: 'INVALID_JSON',
    statusCode: 422,
    message: parsedNonObject
      ? 'AI provider returned JSON that is not an extraction object.'
      : 'AI provider returned malformed JSON that could not be parsed.',
  });
}

function unwrapNestedExtractionPayload(
  parsedJson: Record<string, unknown>
): Record<string, unknown> {
  let current: Record<string, unknown> = parsedJson;

  for (let depth = 0; depth < 3; depth += 1) {
    const hasTopLevelExtractionKey = EXTRACTION_ARRAY_KEYS.some(
      (key) => key in current
    );
    if (hasTopLevelExtractionKey) {
      return current;
    }

    let unwrappedNext: Record<string, unknown> | null = null;
    for (const wrapperKey of NESTED_WRAPPER_KEYS) {
      const candidate = current[wrapperKey];
      if (isPlainRecord(candidate)) {
        unwrappedNext = candidate;
        break;
      }
      if (typeof candidate === 'string') {
        const parsedNested = tryParseJsonValue(candidate.trim());
        if (isPlainRecord(parsedNested)) {
          unwrappedNext = parsedNested;
          break;
        }
      }
    }

    if (!unwrappedNext) {
      return current;
    }

    current = unwrappedNext;
  }

  return current;
}

function normalizeMissingExtractionFields(
  payload: Record<string, unknown>
): Record<string, unknown> {
  const normalized: Record<string, unknown> = { ...payload };

  const presentExtractionKeys = EXTRACTION_ARRAY_KEYS.filter(
    (key) => key in normalized
  );
  const hasNonEmptyCategoryArray = EXTRACTION_ARRAY_KEYS.some((key) => {
    const value = normalized[key];
    return Array.isArray(value) && value.length > 0;
  });

  // Preserve strict schema rejection on clearly incomplete skeletons such as { functionalRequirements: [] },
  // while safely defaulting omitted empty arrays when the AI produced a substantive extraction object.
  if (presentExtractionKeys.length >= 2 || hasNonEmptyCategoryArray) {
    for (const key of EXTRACTION_ARRAY_KEYS) {
      if (normalized[key] === undefined) {
        normalized[key] = [];
      }
    }
  }

  for (const [arrayKey, expectedCategory] of CATEGORY_ARRAY_KEY_MAP) {
    const rawList = normalized[arrayKey];
    if (!Array.isArray(rawList)) {
      continue;
    }

    normalized[arrayKey] = rawList.map((entry) => {
      if (!isPlainRecord(entry)) {
        return entry;
      }

      const item: Record<string, unknown> = { ...entry };

      // Only fill missing category; never overwrite an explicit mismatched category.
      if (item.category === undefined) {
        item.category = expectedCategory;
      }

      if (item.confidence === undefined) {
        item.confidence = null;
      }

      // Normalize omitted sourceQuote/sourceType to null; explicit items with null
      // are still strictly rejected by verifyExtractionEvidence() (MISSING_EXPLICIT_QUOTATION).
      if (item.sourceQuote === undefined) {
        item.sourceQuote = null;
      }
      if (item.sourceType === undefined) {
        item.sourceType = null;
      }

      return item;
    });
  }

  if (Array.isArray(normalized.sourceReferences)) {
    normalized.sourceReferences = normalized.sourceReferences.map((entry) => {
      if (!isPlainRecord(entry)) {
        return entry;
      }
      const ref: Record<string, unknown> = { ...entry };
      if (ref.itemIds === null) {
        delete ref.itemIds;
      }
      return ref;
    });
  }

  return normalized;
}

export async function extractProjectBrief(
  rawInput: ExtractionServiceInput,
  options: ExtractProjectBriefOptions = {}
): Promise<ExtractionServiceOutput> {
  const parsedInput = extractionInputSchema.safeParse(rawInput);

  if (!parsedInput.success) {
    throw new ExtractionError({
      code: 'INVALID_INPUT',
      statusCode: 400,
      message: parsedInput.error.issues.map((issue) => issue.message).join(' '),
    });
  }

  // Keep originalRequest and additionalContext strictly unmodified from rawInput.
  const preservedOriginalRequest = rawInput.originalRequest;
  const preservedAdditionalContext = rawInput.additionalContext;

  const provider = options.provider ?? createConfiguredAIProvider();

  let aiResponse;
  try {
    aiResponse = await provider.generateStructuredJson({
      systemInstruction: SYSTEM_INSTRUCTION,
      userPrompt: buildUserPrompt({
        requestId: parsedInput.data.requestId,
        projectName: parsedInput.data.projectName,
        clientName: parsedInput.data.clientName,
        originalRequest: preservedOriginalRequest,
        additionalContext: preservedAdditionalContext,
      }),
      responseSchema: EXTRACTION_JSON_SCHEMA,
      timeoutMs: options.timeoutMs,
      signal: options.signal,
    });
  } catch (err) {
    if (err instanceof AIProviderError) {
      throw err;
    }
    throw err;
  }

  const parsedJson = parseProviderJson(aiResponse.rawText);
  const unwrappedJson = unwrapNestedExtractionPayload(parsedJson);
  const normalizedJson = normalizeMissingExtractionFields(unwrappedJson);

  const candidateResult = {
    ...normalizedJson,
    requestId: parsedInput.data.requestId,
    extractedAt: new Date().toISOString(),
    provider: aiResponse.provider,
    model: aiResponse.model,
  };

  const verification = verifyExtractionEvidence(candidateResult, {
    originalRequest: preservedOriginalRequest,
    additionalContext: preservedAdditionalContext,
  });

  if (!verification.valid) {
    const hasOnlySchemaErrors = verification.errors.every(
      (err) => err.code === 'INVALID_SCHEMA'
    );

    throw new ExtractionError({
      code: hasOnlySchemaErrors
        ? 'SCHEMA_VALIDATION_FAILED'
        : 'EVIDENCE_VERIFICATION_FAILED',
      statusCode: 422,
      message: hasOnlySchemaErrors
        ? 'AI extraction output failed Zod schema validation.'
        : 'AI extraction output failed deterministic evidence verification.',
      details: verification.errors,
    });
  }

  return {
    extraction: verification.result,
    confirmedRequirements: verification.confirmedRequirements,
    inferredSuggestions: verification.inferredSuggestions,
    preservedOriginalRequest,
  };
}
