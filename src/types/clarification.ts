import type { DetectedGap } from './gapRadar';
import type { DetectedConflict } from './conflictDetector';

export type ClarificationPriority = 'critical' | 'important' | 'optional';

export interface ClarificationAnswer {
  questionId: string;
  answer: string;
  answeredAt: string;
  resolved: boolean;
}

export interface ClarificationQuestion {
  id: string;
  sourceEngine: 'gap_radar' | 'conflict_detector' | 'scope_guard';
  category: string;
  question: string;
  whyItMatters: string;
  severity: 'critical' | 'high' | 'medium' | 'low';
  priority: ClarificationPriority;
  resolved: boolean;
  answer?: string;
  answeredAt?: string;
}

export interface ClarificationWorkspaceState {
  questions: ClarificationQuestion[];
  answers: Record<string, ClarificationAnswer>;
  resolvedIds: Set<string>;
}

export interface ClarificationSummary {
  total: number;
  resolved: number;
  unresolved: number;
  byPriority: Record<ClarificationPriority, { total: number; resolved: number }>;
  unresolvedCritical: ClarificationQuestion[];
  remainingGaps: ClarificationQuestion[];
}
