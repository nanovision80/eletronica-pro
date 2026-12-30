import type { Component, Draft } from './component';
import type { DupAction } from './review';

export interface Movement {
  id: number;
  componentId: string;
  label: string;
  before: number;
  after: number;
  reason: string;
  at: string;
}

export interface StockResponse {
  catalogId: string;
  rev: number;
  lowLimit: number;
  items: Component[];
}

export interface CommitRow {
  draft: Draft;
  action?: DupAction;
  original?: { id: string; createdAt: string; updatedAt: string };
}

export interface BackupInfo {
  copies: { name: string; size: number; at: string }[];
  lastDownload: string | null;
  changedSinceDownload: boolean;
  addresses: string[];
  dataDir: string;
}
