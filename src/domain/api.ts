import type { Component, Draft } from './component';
import type { DupAction } from './review';
import type { LineResult } from '../projects/match';

export interface Movement {
  id: number;
  componentId: string;
  label: string;
  before: number;
  after: number;
  reason: string;
  at: string;
  /** Projeto da montagem que causou a mudança. `projectId` é nulo se ele foi excluído. */
  project: string | null;
  projectId: string | null;
}

export interface StockResponse {
  catalogId: string;
  rev: number;
  lowLimit: number;
  /** Nome mostrado na saudação; vazio enquanto não for definido. */
  userName: string;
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

export interface ProjectSummary {
  id: string;
  title: string;
  status: string;
  difficulty: string;
  tags: string[];
  updatedAt: string;
  /** Linhas da lista de materiais em cada estado. */
  counts: Record<LineResult['status'], number>;
  /** Todas as peças estão no estoque. */
  ready: boolean;
  /** Componentes do estoque que servem ao projeto, mesmo sem unidades agora. */
  uses: string[];
  /** Texto de cada linha de materiais, para a busca. */
  materials: string[];
}

export interface Build {
  id: number;
  units: number;
  at: string;
  undoneAt: string | null;
}

export interface ProjectDetail extends Omit<ProjectSummary, 'materials'> {
  version: number;
  markdown: string;
  createdAt: string;
  /** Quantidade de montagens usada em `lines`. */
  units: number;
  hasMaterials: boolean;
  lines: LineResult[];
  builds: Build[];
  /** Endereço original de cada imagem e o da cópia local, ou o motivo de não haver cópia. */
  images: Record<string, { local: string } | { error: string } | { waiting: true }>;
}

export interface Datasheet {
  id: string;
  title: string;
  reference: string;
  size: number;
  createdAt: string;
  components: string[];
  /** O registro existe, mas o PDF não está na pasta. */
  missing: boolean;
}

/** Um site da busca externa. `{q}` no endereço é trocado pela referência. */
export interface SearchSite {
  name: string;
  url: string;
}

export interface FindResult {
  projects: { id: string; title: string }[];
  datasheets: { id: string; title: string }[];
}
