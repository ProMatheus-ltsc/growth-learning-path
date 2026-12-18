export type AITier = 'delegate' | 'collaborate' | 'human';
export type DepthTier = 'deep' | 'standard' | 'overview';
export type SubjectId =
  | 'communication'
  | 'leadership'
  | 'metacognition'
  | 'career'
  | 'investing'
  | 'family'
  | 'business';

export interface AIRole {
  aiDoes: string[];
  humanMust: string[];
  verify: string[];
  prompt: string;
}

export interface ModuleConfig {
  id: string; seq: number; subjectId: SubjectId;
  title: string; code: string; desc: string;
  depth: DepthTier; aiTier: AITier; weight: number;
  passScore: number; contentStatus: 'full' | 'draft';
  minQuizCount?: number; minSubjectiveCount?: number; minTaskCount?: number;
  quizDrawSize?: number; sourceRefs?: string[];
}

/** public/content/growth/curriculum.json 的模块索引条目（字段与 meta.json 同构，不含 sourceRefs） */
export interface CurriculumModuleMeta {
  id: string; seq: number; title: string; code: string; desc: string;
  depth: DepthTier; aiTier: AITier; weight: number;
  passScore: number; quizDrawSize: number; contentStatus: 'full' | 'draft';
}

export interface CurriculumSubject {
  id: SubjectId;
  title: string;
  modules: CurriculumModuleMeta[];
}

export interface CurriculumIndex {
  version: string;
  subjects: CurriculumSubject[];
}

export interface LessonNode {
  id: string; seq: number; title: string; durationMin: number;
  content: string;
  /** 人工必须掌握的拓展讲解（Markdown）；缺省时学习页只展示 humanMust/verify 清单 */
  humanGuide?: string;
  aiTier?: AITier; aiRole: AIRole; sourceRefs?: string[];
}

export interface Question {
  id: string; type: 'single' | 'multiple' | 'boolean'; difficulty: 1 | 2 | 3;
  isEnglish?: boolean; nodeId?: string; stem: string; options: string[]; answer: number[];
  explanation: string; aiTier: AITier;
}

export interface Subjective {
  id: string; mode: 'text' | 'voice' | 'dialog'; title: string; scenario: string;
  points: string[]; reference: string; isEnglish?: boolean;
  aiAssist: { canDo: string; cannotDo: string };
}

export interface Task {
  id: string; mode: 'deliverable' | 'practice' | 'experiment'; title: string; desc: string;
  deliverables: string[]; evaluateHint: string;
  aiWorkflow: string[]; humanCheck: string[];
}

export interface GlossaryItem { id: string; en: string; cn: string; meaning: string; }

export interface ContentPackModule {
  subject: SubjectId; module: string; title: string; depth: DepthTier;
  aiTier: AITier; sourceRefs: string[]; manual: string; counts: Record<string, number>;
}

export interface ContentPack {
  version: string; generatedAt: string; checksum: string; modules: ContentPackModule[];
}
