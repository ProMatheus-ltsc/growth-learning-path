import { createHashRouter, Navigate } from 'react-router-dom';
import App from './App';
import Home from './pages/Home';
import Subject from './pages/Subject';
import ModuleLearn from './pages/ModuleLearn';
import Quiz from './pages/Quiz';
import SubjectivePage from './pages/Subjective';
import TaskPage from './pages/Task';
import Milestone from './pages/Milestone';
import AIMap from './pages/AIMap';
import Toolbox from './pages/Toolbox';
import Glossary from './pages/Glossary';
import Stats from './pages/Stats';
import Settings from './pages/Settings';

export const router = createHashRouter([{
  path: '/', element: <App />, children: [
    { index: true, element: <Home /> },
    { path: 'subject/:sid', element: <Subject /> },
    { path: 'subject/:sid/module/:mid/learn', element: <ModuleLearn /> },
    { path: 'subject/:sid/module/:mid/quiz', element: <Quiz /> },
    { path: 'subject/:sid/module/:mid/subjective', element: <SubjectivePage /> },
    { path: 'subject/:sid/module/:mid/task', element: <TaskPage /> },
    { path: 'subject/:sid/module/:mid/milestone', element: <Milestone /> },
    { path: 'ai-map', element: <AIMap /> },
    { path: 'toolbox', element: <Toolbox /> },
    { path: 'glossary', element: <Glossary /> },
    { path: 'stats', element: <Stats /> },
    { path: 'settings', element: <Settings /> },
    // 未知路由按契约 3.1（F-001）回落首页，并通过 history state 提示「页面不存在」
    { path: '*', element: <Navigate to="/" replace state={{ notFound: true }} /> }
  ]
}]);
