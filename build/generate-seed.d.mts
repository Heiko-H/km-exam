export interface SeedData {
  techniques?: Array<{
    id: string;
    title: string;
    teaser?: string | null;
    details?: string | null;
    modification_date: string;
    tags?: string[];
    translations?: Record<string, {
      title?: string;
      teaser?: string;
      details?: string;
    }>;
  }>;
  tags?: Array<{
    id: string;
    title: string;
    modification_date: string;
    translations?: Record<string, { title?: string }>;
  }>;
}

export const PERMISSIONS: readonly string[];
export const DEFAULT_ROLE_ID: string;
export function sqlLiteral(value: string | number | boolean | null | undefined): string;
export function generateSeedSql(data: SeedData): string;
export function writeSeed(): void;