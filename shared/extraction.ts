import { z } from 'zod';

export const EXTRACTION_CATEGORIES = [
  'functional_requirement',
  'non_functional_requirement',
  'deliverable',
  'constraint',
  'ambiguous_statement',
  'missing_information',
] as const;

export const extractionCategorySchema = z.enum(EXTRACTION_CATEGORIES);
export type ExtractionCategory = z.infer<typeof extractionCategorySchema>;

export const EPISTEMIC_STATUSES = ['explicit', 'inferred'] as const;
export const epistemicStatusSchema = z.enum(EPISTEMIC_STATUSES);
export type EpistemicStatus = z.infer<typeof epistemicStatusSchema>;

export const CONFIDENCE_LEVELS = ['high', 'medium', 'low'] as const;
export const confidenceLevelSchema = z.enum(CONFIDENCE_LEVELS);
export type ConfidenceLevel = z.infer<typeof confidenceLevelSchema>;

export const SOURCE_TYPES = ['original_request', 'additional_context'] as const;
export const nonNullSourceTypeSchema = z.enum(SOURCE_TYPES);
export const sourceTypeSchema = nonNullSourceTypeSchema.nullable();
export type NonNullSourceType = z.infer<typeof nonNullSourceTypeSchema>;
export type SourceType = z.infer<typeof sourceTypeSchema>;

export const extractedItemSchema = z.object({
  id: z.string().trim().min(1),
  category: extractionCategorySchema,
  description: z.string().trim().min(1),
  sourceQuote: z.string().nullable(),
  sourceType: sourceTypeSchema,
  epistemicStatus: epistemicStatusSchema,
  confidence: confidenceLevelSchema.nullable(),
});

export type ExtractedItem = z.infer<typeof extractedItemSchema>;

function createCategoryItemSchema<TCategory extends ExtractionCategory>(
  category: TCategory
) {
  return extractedItemSchema.extend({
    category: z.literal(category),
  });
}

export const functionalRequirementItemSchema = createCategoryItemSchema(
  'functional_requirement'
);
export const nonFunctionalRequirementItemSchema = createCategoryItemSchema(
  'non_functional_requirement'
);
export const deliverableItemSchema = createCategoryItemSchema('deliverable');
export const constraintItemSchema = createCategoryItemSchema('constraint');
export const ambiguousStatementItemSchema = createCategoryItemSchema(
  'ambiguous_statement'
);
export const missingInformationItemSchema = createCategoryItemSchema(
  'missing_information'
);

export const sourceReferenceSchema = z.object({
  id: z.string().trim().min(1),
  quote: z.string().min(1),
  sourceType: nonNullSourceTypeSchema,
  itemIds: z.array(z.string().trim().min(1)).optional(),
});

export type SourceReference = z.infer<typeof sourceReferenceSchema>;

export const structuredExtractionResultSchema = z.object({
  requestId: z.string().trim().min(1),
  extractedAt: z.string().datetime(),
  provider: z.string().trim().min(1),
  model: z.string().trim().min(1),
  functionalRequirements: z.array(functionalRequirementItemSchema),
  nonFunctionalRequirements: z.array(nonFunctionalRequirementItemSchema),
  deliverables: z.array(deliverableItemSchema),
  constraints: z.array(constraintItemSchema),
  ambiguousStatements: z.array(ambiguousStatementItemSchema),
  missingInformation: z.array(missingInformationItemSchema),
  sourceReferences: z.array(sourceReferenceSchema),
});

export type StructuredExtractionResult = z.infer<
  typeof structuredExtractionResultSchema
>;

export interface ExtractionSources {
  readonly originalRequest: string;
  readonly additionalContext?: string;
}

export const extractRequestParamsSchema = z.object({
  id: z
    .string()
    .transform((value) => value.trim())
    .refine((value) => value.length > 0 && value.length <= 64, {
      message: 'A valid request ID is required.',
    }),
});

export const extractRequestBodySchema = z.object({
  projectName: z
    .string()
    .transform((value) => value.trim())
    .refine((value) => value.length > 0 && value.length <= 140, {
      message: 'projectName is required and must be 140 characters or fewer.',
    }),
  clientName: z
    .string()
    .transform((value) => value.trim())
    .refine((value) => value.length <= 120, {
      message: 'clientName must be 120 characters or fewer.',
    })
    .optional()
    .default(''),
  originalRequest: z
    .string()
    .refine((value) => value.trim().length > 0, {
      message: 'originalRequest is required and must not be empty.',
    })
    .refine((value) => value.length <= 25000, {
      message: 'originalRequest must not exceed 25,000 characters.',
    }),
  additionalContext: z
    .string()
    .refine((value) => value.length <= 25000, {
      message: 'additionalContext must not exceed 25,000 characters.',
    })
    .optional(),
});

export type ExtractRequestBody = z.input<typeof extractRequestBodySchema>;

export const extractSuccessResponseSchema = z.object({
  status: z.literal('ok'),
  extraction: structuredExtractionResultSchema,
});

export type ExtractSuccessResponse = z.infer<typeof extractSuccessResponseSchema>;

export const extractErrorResponseSchema = z.object({
  status: z.literal('error'),
  code: z.string().min(1),
  message: z.string().min(1),
  details: z
    .array(
      z.object({
        code: z.string().min(1),
        field: z.string().optional(),
        itemId: z.string().optional(),
        message: z.string().min(1),
      })
    )
    .optional(),
});

export type ExtractErrorResponse = z.infer<typeof extractErrorResponseSchema>;

