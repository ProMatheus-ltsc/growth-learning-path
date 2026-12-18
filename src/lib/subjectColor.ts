const SUBJECT_COLORS: Record<string, string> = {
  communication: '#2563eb',
  leadership: '#7c3aed',
  metacognition: '#0891b2',
  career: '#059669',
  investing: '#d97706',
  family: '#e11d48',
  business: '#db2777',
};

export function subjectColor(sid: string): string {
  return SUBJECT_COLORS[sid] ?? '#2563eb';
}
