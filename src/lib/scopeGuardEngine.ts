import {
  isConfirmedEvidenceItem,
} from './extractionWorkflow.ts';
import type {
  ScopeClassification,
  ScopeGuardSummary,
  ScopeItem,
  ScopeSeverity,
} from '../types/scopeGuard.ts';
import type {
  ExtractedItem,
  SourceType,
  StructuredExtractionResult,
} from '../types/request.ts';

const EXCLUSION_PATTERNS = [
  /out of scope/i,
  /out-of-scope/i,
  /excluded/i,
  /not in v1/i,
  /not required/i,
  /deferred to/i,
  /no need for/i,
  /skip for now/i,
  /future release/i,
  /phase 2/i,
  /not in scope/i,
];

const SCOPE_CREEP_PATTERNS = [
  /nice to have/i,
  /could also/i,
  /maybe/i,
  /future[- ]proof/i,
  /scale to millions/i,
  /and more/i,
  /etc\.?/i,
  /unlimited/i,
  /if time permits/i,
  /bonus/i,
  /as much as possible/i,
  /any other/i,
];

const DEPENDENCY_PATTERNS = [
  /third[- ]party/i,
  /external (?:api|service|platform|provider)/i,
  /integrate with/i,
  /integration with/i,
  /api integration/i,
  /payment gateway/i,
  /stripe|paypal|twilio|salesforce|sendgrid|auth0|oauth/i,
  /webhook/i,
];

function splitSentences(text: string): string[] {
  return text
    .split(/(?<=[.?!])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 5);
}

function findExactSource(
  substring: string,
  originalRequest: string,
  additionalContext?: string
): SourceType {
  if (originalRequest.includes(substring)) {
    return 'original_request';
  }
  if (additionalContext && additionalContext.includes(substring)) {
    return 'additional_context';
  }
  return null;
}

export function analyzeProjectScope(
  extraction: StructuredExtractionResult,
  originalRequest: string,
  additionalContext?: string
): ScopeGuardSummary {
  const scopeItems: ScopeItem[] = [];
  let counter = 1;
  const seenQuotes = new Set<string>();

  const trimmedOriginal = originalRequest.trim();
  const trimmedContext = (additionalContext ?? '').trim();

  if (trimmedOriginal.length === 0 && trimmedContext.length === 0) {
    return {
      totalItems: 0,
      inScopeCount: 0,
      outOfScopeCount: 0,
      needsClarificationCount: 0,
      scopeCreepRiskCount: 0,
      items: [],
    };
  }

  // 1. Explicit Exclusions (Out of Scope)
  const allSentences: { text: string; sourceType: 'original_request' | 'additional_context' }[] = [
    ...splitSentences(trimmedOriginal).map((text) => ({ text, sourceType: 'original_request' as const })),
    ...splitSentences(trimmedContext).map((text) => ({ text, sourceType: 'additional_context' as const })),
  ];

  for (const { text, sourceType } of allSentences) {
    const isExclusion = EXCLUSION_PATTERNS.some((pattern) => pattern.test(text));
    if (isExclusion && !seenQuotes.has(text)) {
      seenQuotes.add(text);
      scopeItems.push({
        id: `SCOPE-OUT-${String(counter++).padStart(2, '0')}`,
        title: 'Explicitly Excluded Feature / Boundary',
        description: text,
        classification: 'out_of_scope',
        severity: 'high',
        sourceQuote: text,
        sourceType,
        explanation: 'The client brief explicitly designates this item as excluded or deferred from the current release.',
        potentialImpact: 'Accepting requests to re-introduce this feature without an approved change order will directly cause budget overruns and timeline slippage.',
        recommendedAction: 'Enforce scope exclusion boundary; document in contract as non-deliverable for initial release.',
      });
    }
  }

  // 2. Scope Creep Risks
  for (const { text, sourceType } of allSentences) {
    const isScopeCreep = SCOPE_CREEP_PATTERNS.some((pattern) => pattern.test(text));
    if (isScopeCreep && !seenQuotes.has(text)) {
      seenQuotes.add(text);
      scopeItems.push({
        id: `SCOPE-RISK-${String(counter++).padStart(2, '0')}`,
        title: 'Scope Creep Risk Detected',
        description: text,
        classification: 'scope_creep_risk',
        severity: 'high',
        sourceQuote: text,
        sourceType,
        explanation: 'Open-ended or aspirational phrasing introduces undefined boundary expansion.',
        potentialImpact: 'Unbounded client expectations and unplanned engineering effort.',
        recommendedAction: 'Formulate explicit numerical thresholds or cap feature scope in a formal Statement of Work (SOW).',
      });
    }
  }

  // 3. Dependencies and Third-Party Integrations
  for (const { text, sourceType } of allSentences) {
    const isDependency = DEPENDENCY_PATTERNS.some((pattern) => pattern.test(text));
    if (isDependency && !seenQuotes.has(text)) {
      seenQuotes.add(text);
      scopeItems.push({
        id: `SCOPE-DEP-${String(counter++).padStart(2, '0')}`,
        title: 'Third-Party Integration / Dependency Boundary',
        description: text,
        classification: 'needs_clarification',
        severity: 'medium',
        sourceQuote: text,
        sourceType,
        explanation: 'External dependency or API integration requirement identified in client brief.',
        potentialImpact: 'Deliverable depends on third-party API availability, rate limits, sandbox credentials, and external service uptime.',
        recommendedAction: 'Verify API documentation, developer access keys, and external SLA commitments with client.',
      });
    }
  }

  // 4. Confirmed In-Scope Deliverables & Functional Requirements
  const confirmedItems: ExtractedItem[] = [
    ...extraction.deliverables,
    ...extraction.functionalRequirements,
  ].filter(isConfirmedEvidenceItem);

  for (const item of confirmedItems) {
    if (item.sourceQuote && !seenQuotes.has(item.sourceQuote)) {
      seenQuotes.add(item.sourceQuote);
      scopeItems.push({
        id: `SCOPE-IN-${item.id}-${String(counter++).padStart(2, '0')}`,
        title: `Confirmed Scope: ${item.id}`,
        description: item.description,
        classification: 'in_scope',
        severity: 'low',
        sourceQuote: item.sourceQuote,
        sourceType: item.sourceType,
        explanation: 'Confirmed client deliverable or functional requirement backed by verbatim source evidence.',
        potentialImpact: 'Core baseline feature required for client acceptance and sign-off.',
        recommendedAction: 'Track as committed v1 deliverable in engineering sprint plan.',
      });
    }
  }

  // 5. Unconfirmed Features Requiring Approval (Inferred items in deliverables/requirements)
  const unconfirmedExtractedItems: ExtractedItem[] = [
    ...extraction.deliverables,
    ...extraction.functionalRequirements,
  ].filter((item) => !isConfirmedEvidenceItem(item));

  for (const item of unconfirmedExtractedItems) {
    if (!seenQuotes.has(item.id)) {
      seenQuotes.add(item.id);
      scopeItems.push({
        id: `SCOPE-UNCONFIRMED-${item.id}-${String(counter++).padStart(2, '0')}`,
        title: `Unconfirmed Feature Requiring Approval: ${item.id}`,
        description: item.description,
        classification: 'needs_clarification',
        severity: 'medium',
        sourceQuote: item.sourceQuote ?? null,
        sourceType: item.sourceType ?? null,
        explanation: 'Inferred suggestion from extraction that is not supported by confirmed client quotations. Must not be treated as committed scope.',
        potentialImpact: 'Unilateral commitment to this requirement without client sign-off risks engineering rework and unbilled scope expansion.',
        recommendedAction: 'Present to client as an optional proposed enhancement requiring formal authorization before sprint backlog inclusion.',
      });
    }
  }

  // 6. Needs Clarification (Ambiguous Statements & Inferred Non-Confirmed Items)
  for (const amb of extraction.ambiguousStatements) {
    const quote = amb.sourceQuote ?? null;
    const sourceType = quote ? findExactSource(quote, originalRequest, additionalContext) : null;
    scopeItems.push({
      id: `SCOPE-UNCERTAIN-${amb.id}-${String(counter++).padStart(2, '0')}`,
      title: `Ambiguous Scope: ${amb.id}`,
      description: amb.description,
      classification: 'needs_clarification',
      severity: 'medium',
      sourceQuote: quote,
      sourceType,
      explanation: 'Vague or unquantified requirement that lacks objective acceptance criteria.',
      potentialImpact: 'Risk of conflicting interpretations between client and engineering team during handoff.',
      recommendedAction: 'Clarify exact operational constraints and definitions with client prior to sign-off.',
    });
  }

  for (const inferred of extraction.missingInformation) {
    scopeItems.push({
      id: `SCOPE-UNCERTAIN-${inferred.id}-${String(counter++).padStart(2, '0')}`,
      title: `Unspecified Scope Detail: ${inferred.id}`,
      description: inferred.description,
      classification: 'needs_clarification',
      severity: 'medium',
      sourceQuote: null,
      sourceType: null,
      explanation: 'Critical detail or dependency omitted from the client intake brief.',
      potentialImpact: 'Blocker during implementation if architecture decisions are made on assumptions.',
      recommendedAction: 'Request client clarification on missing specification before finalizing commitments.',
    });
  }

  const inScopeCount = scopeItems.filter((i) => i.classification === 'in_scope').length;
  const outOfScopeCount = scopeItems.filter((i) => i.classification === 'out_of_scope').length;
  const needsClarificationCount = scopeItems.filter((i) => i.classification === 'needs_clarification').length;
  const scopeCreepRiskCount = scopeItems.filter((i) => i.classification === 'scope_creep_risk').length;

  return {
    totalItems: scopeItems.length,
    inScopeCount,
    outOfScopeCount,
    needsClarificationCount,
    scopeCreepRiskCount,
    items: scopeItems,
  };
}
