export type Level = string;
export type Language = 'de' | 'en' | 'fr' | 'it' | 'es';
export type TranslationLanguage = Exclude<Language, 'de'>;
export interface LanguageStatus {
  updatedAt?: string;
  needsUpdate: boolean;
}

export type LanguageStatusMap = Partial<Record<Language, LanguageStatus>>;

export interface TranslatedContent {
  title?: string;
  teaser?: string;
  details?: string;
}

export type Translations = Partial<Record<TranslationLanguage, TranslatedContent>>;

export interface LocalizedText {
  title?: string;
  teaser?: string;
  details?: string;
  translations?: Translations;
}

export interface Technique extends LocalizedText {
  title: string;
  id: string;
  tags: string[];
  modification_date: string;
  languageStatus?: LanguageStatusMap;
}

export type GeneralTask = Technique;

export interface Tag extends Pick<LocalizedText, 'translations'> {
  title: string;
  id: string;
  isExamLevel: boolean;
  isGeneralTask: boolean;
  modification_date: string;
  languageStatus?: LanguageStatusMap;
}

/** A Supabase Auth user's profile (table public.profiles). */
export interface Profile {
  id: string;
  name: string;
  email: string;
  shortcode: string;
  country: string;
  details: string;
  /** Effective permissions (direct + roles, with implications). */
  permissions: string[];
  blocked: boolean;
  modification_date: string;
}

/** Profiles appear as examiners in exam containers. */
export type Examiner = Profile;

export interface Role {
  id: string;
  name: string;
  description: string;
  is_default: boolean;
  permissions: string[];
  modification_date: string;
}

export interface GeneralExam {
  id: string;
  name: string;
  level: Level;
  techniqueIds: string[];
  kind?: 'general' | 'random';
  seedNumber?: number;
  randomConfig?: Record<Level, number>;
  date?: string;
  modification_date: string;
}

export interface Candidate {
  id: string;
  name: string;
  email: string;
  levels: Level[];
  examinerIds: string[];
  examinerId?: string;
  cancelled: boolean;
}

export interface ExamDefinition extends GeneralExam {
  kind: 'general' | 'random';
  techniqueIds: string[];
}

export interface CandidateTaskResult {
  passed: boolean;
  repeated: boolean;
  note: string;
  ratings: Ratings;
}

export interface ExaminerEvaluation {
  tasks: Record<string, CandidateTaskResult>;
  generalNote: string;
  passed?: boolean;
}

export interface ExamEvent {
  id: string;
  location: string;
  date: string;
  startTime: string;
  archived: boolean;
  examinerIds: string[];
  details: string;
  createdBy: string;
  exams: ExamDefinition[];
  candidates: Candidate[];
  results: Record<string, Record<string, Record<string, ExaminerEvaluation>>>;
  modification_date: string;
}

export type RatingCriterion = 'technique' | 'reflexes' | 'conditioning' | 'stability';
export type Ratings = Partial<Record<RatingCriterion, number>>;

export interface ExamData {
  techniques: Technique[];
  tags: Tag[];
  examiners: Examiner[];
  generalTasks: GeneralTask[];
}
