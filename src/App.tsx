import { useEffect, useMemo, useState } from 'react';
import { Layout, type NavGroup, type NavLeaf } from '@shared/core/components/Layout';
import {
  BarChart3,
  BookOpen,
  Briefcase,
  Compass,
  FileText,
  GraduationCap,
  Heart,
  Home,
  Lightbulb,
  Map,
  MessagesSquare,
  Settings as SettingsIcon,
  TrendingUp,
  Users,
  Wrench,
} from 'lucide-react';
import { Outlet } from 'react-router-dom';
import StorageWarning from './components/StorageWarning';
import { loadCurriculum } from './storage';
import type { CurriculumIndex, SubjectId } from './types';

// 课题图标：按 subject.id 映射，未知课题回退 BookOpen
const SUBJECT_ICONS: Record<SubjectId, React.ElementType> = {
  communication: MessagesSquare,
  leadership: Users,
  metacognition: Lightbulb,
  career: Compass,
  investing: TrendingUp,
  family: Heart,
  business: Briefcase,
};

const CIRCLED_NUMBERS = ['①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧', '⑨', '⑩', '⑪', '⑫', '⑬', '⑭', '⑮', '⑯', '⑰', '⑱', '⑲', '⑳'];

function seqBadge(seq: number): string {
  return CIRCLED_NUMBERS[seq - 1] ?? `${seq}.`;
}

const FUNCTION_GROUPS: NavGroup[] = [
  { key: 'ai-map', label: 'AI 地图', icon: Map, to: '/ai-map' },
  { key: 'toolbox', label: '工具箱', icon: Wrench, to: '/toolbox' },
  { key: 'glossary', label: '术语库', icon: BookOpen, to: '/glossary' },
  { key: 'stats', label: '学习统计', icon: BarChart3, to: '/stats' },
  { key: 'settings', label: '设置', icon: SettingsIcon, to: '/settings' },
];

// 根布局：@shared/core Layout 渲染侧边栏/抽屉与主内容区
// user={null} 显式声明已注入用户态，绕过基座内部 useAuth（本站无登录态）
export default function App() {
  const [subjects, setSubjects] = useState<CurriculumIndex['subjects']>([]);

  useEffect(() => {
    let alive = true;
    loadCurriculum()
      .then((data) => {
        if (alive) setSubjects(Array.isArray(data.subjects) ? data.subjects : []);
      })
      .catch(() => {
        // 课程索引加载失败时保留首页 + 5 功能入口，不伪造模块
      });
    return () => {
      alive = false;
    };
  }, []);

  const groups = useMemo<NavGroup[]>(() => {
    const subjectGroups: NavGroup[] = subjects.map((subject) => ({
      key: subject.id,
      label: subject.title,
      icon: SUBJECT_ICONS[subject.id] ?? BookOpen,
      children: [...subject.modules]
        .sort((a, b) => a.seq - b.seq)
        .map<NavLeaf>((mod) => ({
          to: `/subject/${subject.id}/module/${mod.id}/learn`,
          icon: FileText,
          label: `${seqBadge(mod.seq)} ${mod.title}`,
        })),
    }));
    return [
      { key: 'home', label: '首页', icon: Home, to: '/', end: true },
      ...subjectGroups,
      ...FUNCTION_GROUPS,
    ];
  }, [subjects]);

  return (
    <Layout
      groups={groups}
      appConfig={{ name: 'AI 时代成长学习路径', icon: GraduationCap }}
      storageKey="growth-nav"
      user={null}
    >
      <StorageWarning />
      <Outlet />
      <footer className="mt-10 border-t border-slate-200 pt-4">
        <p data-testid="site-disclaimer" className="text-center text-xs text-slate-500">
          本站内容仅用于教育学习，不构成投资建议、心理治疗或法律意见；不提供具体买卖指令，也不替代你的独立判断。
        </p>
      </footer>
    </Layout>
  );
}
