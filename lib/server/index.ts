/**
 * DesignForge Server Module
 *
 * Exports all server-side functionality for the dashboard.
 *
 * @module designforge/lib/server
 */

// Types
export type {
  RunStatus,
  PhaseStatus,
  RunConfig,
  RunMetadata,
  PhaseProgress,
  IssueCount,
  ArtifactManifest,
  EventType,
  DesignForgeEvent,
  RunStartEvent,
  RunProgressEvent,
  RunCompleteEvent,
  RunErrorEvent,
  PhaseStartEvent,
  PhaseProgressEvent,
  PhaseCompleteEvent,
  IssueFoundEvent,
  ScreenshotCapturedEvent,
  PlanStatus,
  PlanItemStatus,
  EffortLevel,
  PlanCategory,
  ImplementationPlan,
  PlanItem,
  SuggestedFix,
  FileChange,
  UserQuestion,
  QuestionOption,
  PlanSummary,
  UserFeedback,
  GeneratedPrompt,
  PromptContext,
  PromptSection,
  PromptItem,
  ApiResponse,
  PaginatedResponse,
  RunListItem,
  RunDetail,
  SSEMessage,
  WebSocketMessage,
} from './types';

// Event Emitter
export { eventEmitter } from './event-emitter';
export type { DesignForgeEventEmitter } from './event-emitter';

// Run Manager
export { runManager } from './run-manager';
export type { RunManager } from './run-manager';

// Plan Generator
export {
  generatePlan,
  loadPlan,
  updatePlanItem,
  answerQuestion,
} from './plan-generator';

// Prompt Generator
export { generatePrompt, generateCompactPrompt } from './prompt-generator';

// Knowledge Base Loader
export {
  loadBrandToolkit,
  loadCompanyKB,
  buildBrandContext,
  buildExtendedContext,
  getCompanyKBMarkdown,
  getCondensedCompanyContext,
  hasCompanyKB,
  hasBrandToolkit,
} from './knowledge-base-loader';

// Knowledge Base Types
export type {
  KBDocument,
  KBDocumentType,
  KBUrl,
  KBSummary,
  KBSummarySections,
  KBLeadershipMember,
  KBProject,
  KBProcessingStatus,
  CompanyKnowledgeBase,
  KnowledgeBaseContext,
  ExtendedKnowledgeBaseContext,
} from './types';
