import { z } from 'zod';
import type {
  ExtractedItem,
  ProjectRequest,
  SourceReference,
  StructuredExtractionResult,
} from './request';
import type { GapRadarSummary } from './gapRadar';
import type { ConflictDetectorSummary } from './conflictDetector';
import type { ScopeGuardSummary } from './scopeGuard';
import type { ProjectReadinessSummary, SignOffRecord } from './signOff';

export interface UnifiedClarificationItem {
  id: string;
  sourceEngine: 'gap_radar' | 'conflict_detector' | 'scope_guard';
  category: string;
  question: string;
  severity: 'critical' | 'high' | 'medium' | 'low';
  resolved: boolean;
  notes?: string;
}

export interface ComprehensiveProjectReport {
  reportMetadata: {
    reportId: string;
    reportVersion: string;
    generatedAt: string;
    application: string;
    disclaimer: string;
  };
  projectInfo: {
    requestId: string;
    projectName: string;
    clientName: string;
    createdAt: string;
    originalRequest: string;
    additionalContext?: string;
  };
  extractionSummary: {
    extractedAt: string;
    provider: string;
    model: string;
    confirmedCount: number;
    inferredCount: number;
    confirmedRequirements: ExtractedItem[];
    inferredSuggestions: ExtractedItem[];
    sourceReferences: SourceReference[];
  };
  gapAnalysis: GapRadarSummary;
  conflictAnalysis: ConflictDetectorSummary;
  scopeAnalysis: ScopeGuardSummary;
  readiness: ProjectReadinessSummary;
  clarificationQuestions: UnifiedClarificationItem[];
  signOffRecord: SignOffRecord | null;
}
