import type { PageDesignStatus } from '../../../lib/types/page-designer';

export type ViewMode = 'grid' | 'list';
export type SortBy = 'path' | 'status' | 'lastModified';
export type FilterStatus = 'all' | PageDesignStatus;

export interface PageSummary {
  id: string;
  title: string;
  path: string;
  status: PageDesignStatus;
  feedbackCount: number;
  openFeedbackCount: number;
  lastModifiedAt?: string;
  generatedAt?: string;
  approvedAt?: string;
}

export const STATUS_CONFIG: Record<PageDesignStatus, { label: string; color: string; icon: string }> =
  {
    pending: {
      label: 'Pending',
      color: 'bg-gray-500/20 text-gray-400 border-gray-500/30',
      icon: '...',
    },
    generating: {
      label: 'Generating',
      color: 'bg-blue-500/20 text-blue-400 border-blue-500/30',
      icon: '',
    },
    regenerating: {
      label: 'Regenerating',
      color: 'bg-blue-500/20 text-blue-400 border-blue-500/30',
      icon: '',
    },
    draft: {
      label: 'Draft',
      color: 'bg-amber-500/20 text-amber-400 border-amber-500/30',
      icon: '',
    },
    feedback: {
      label: 'Has Feedback',
      color: 'bg-violet-500/20 text-violet-400 border-violet-500/30',
      icon: '',
    },
    approved: {
      label: 'Approved',
      color: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30',
      icon: '',
    },
    exported: {
      label: 'Exported',
      color: 'bg-cyan-500/20 text-cyan-400 border-cyan-500/30',
      icon: '',
    },
  };
