import { useMemo, useState } from 'react';
import { ConfirmDialog } from '@shared/core/components/ConfirmDialog';
import { useToast } from '@shared/core/hooks/useToast';
import {
  getProgressStore,
  parseProgressExport,
  type ImportMode,
} from '../storage';

/** 本地日期 yyyyMMdd（导出文件名固定为 growth-progress-{yyyyMMdd}.json） */
function ymd(date = new Date()): string {
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  return `${date.getFullYear()}${month}${day}`;
}

export default function Settings() {
  const store = useMemo(() => getProgressStore(), []);
  const { showToast } = useToast();

  const [exportStatus, setExportStatus] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const [file, setFile] = useState<File | null>(null);
  const [mode, setMode] = useState<ImportMode>('merge');
  const [importing, setImporting] = useState(false);
  const [importStatus, setImportStatus] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

  const [resetOpen, setResetOpen] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [resetStatus, setResetStatus] = useState<string | null>(null);
  const [resetError, setResetError] = useState<string | null>(null);

  const handleExport = async () => {
    try {
      const data = await store.exportAll();
      // Blob 下载不依赖 IndexedDB 配额；部分表读取失败时文件里带 partial/failedTables。
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `growth-progress-${ymd()}.json`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      const summary = data.partial
        ? `已导出（部分表读取失败：${(data.failedTables ?? []).join('、')}）`
        : `已导出：测验 ${data.tables.quizRecords.length} 条、主观 ${data.tables.subjectives.length} 条、任务 ${data.tables.tasksRecords.length} 条、打卡 ${data.tables.checkins.length} 天`;
      setExportStatus(summary);
      setExportError(null);
      showToast(summary, 'success');
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      setExportStatus(null);
      setExportError(message);
      showToast(`导出失败：${message}`, 'error');
    }
  };

  const handleImport = async () => {
    if (!file) return;
    setImporting(true);
    setImportStatus(null);
    setImportError(null);
    try {
      const text = await file.text();
      const parsed = parseProgressExport(JSON.parse(text) as unknown);
      const summary = await store.importAll(parsed, mode);
      const summaryText = `导入成功（${mode === 'merge' ? '合并' : '覆盖'}）：测验 ${summary.quizRecords} 条、主观 ${summary.subjectives} 条、任务 ${summary.tasksRecords} 条、打卡 ${summary.checkins} 天、设置 ${summary.settings} 项`;
      setImportStatus(summaryText);
      showToast(summaryText, 'success');
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      setImportError(message);
      showToast(`导入失败：${message}`, 'error');
    } finally {
      setImporting(false);
    }
  };

  const handleReset = async () => {
    setResetting(true);
    setResetStatus(null);
    setResetError(null);
    try {
      await store.resetProgress();
      setResetOpen(false);
      const message = '已重置学习数据（测验/主观/任务/打卡清空，设置保留）';
      setResetStatus(message);
      showToast(message, 'success');
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      setResetOpen(false);
      setResetError(message);
      showToast(`重置失败：${message}`, 'error');
    } finally {
      setResetting(false);
    }
  };

  return (
    <section data-testid="settings-page" className="mx-auto max-w-2xl space-y-6 px-4 py-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-bold">设置</h1>
        <p className="text-sm text-slate-500">
          进度只保存在当前浏览器 IndexedDB；导出 JSON 可备份或换设备恢复，重置只清空学习数据并保留设置。
        </p>
      </header>

      <article className="space-y-3 rounded border border-slate-200 bg-white p-4">
        <h2 className="text-lg font-semibold">导出进度</h2>
        <p className="text-sm text-slate-600">
          下载 growth-progress-{'{yyyyMMdd}'}.json，包含 settings / quizRecords / subjectives / tasksRecords /
          checkins 五张表与 schemaVersion。
        </p>
        <button
          type="button"
          data-testid="settings-export"
          onClick={handleExport}
          className="rounded bg-blue-600 px-4 py-2 text-sm text-white hover:bg-blue-700"
        >
          导出进度 JSON
        </button>
        {exportStatus && (
          <p role="status" data-testid="settings-export-status" className="text-sm text-green-700">
            {exportStatus}
          </p>
        )}
        {exportError && (
          <p role="alert" data-testid="settings-export-error" className="text-sm text-red-600">
            导出失败：{exportError}
          </p>
        )}
      </article>

      <article className="space-y-3 rounded border border-slate-200 bg-white p-4">
        <h2 className="text-lg font-semibold">导入进度</h2>
        <p className="text-sm text-slate-600">
          选择此前导出的 JSON；合并按记录主键 upsert，覆盖先清空各表再写入。文件版本或字段不合法时拒绝导入，现有数据不变。
        </p>
        <div className="flex flex-wrap items-end gap-3 text-sm">
          <label className="flex flex-col gap-1">
            <span className="text-slate-600">进度文件</span>
            <input
              type="file"
              accept="application/json,.json"
              data-testid="settings-import-file"
              onChange={(event) => {
                setFile(event.target.files?.[0] ?? null);
                setImportStatus(null);
                setImportError(null);
              }}
              className="rounded border border-slate-300 p-1.5"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-slate-600">导入方式</span>
            <select
              data-testid="settings-import-mode"
              aria-label="导入方式"
              value={mode}
              onChange={(event) => setMode(event.target.value as ImportMode)}
              className="rounded border border-slate-300 p-2"
            >
              <option value="merge">合并</option>
              <option value="overwrite">覆盖</option>
            </select>
          </label>
          <button
            type="button"
            data-testid="settings-import"
            onClick={handleImport}
            disabled={!file || importing}
            className="rounded bg-blue-600 px-4 py-2 text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-300"
          >
            {importing ? '正在导入…' : '导入进度'}
          </button>
        </div>
        {importStatus && (
          <p role="status" data-testid="settings-import-status" className="text-sm text-green-700">
            {importStatus}
          </p>
        )}
        {importError && (
          <p role="alert" data-testid="settings-import-error" className="text-sm text-red-600">
            导入失败：{importError}
          </p>
        )}
      </article>

      <article className="space-y-3 rounded border border-red-200 bg-white p-4">
        <h2 className="text-lg font-semibold text-red-700">重置学习数据</h2>
        <p className="text-sm text-slate-600">
          清空测验、主观题、任务与打卡记录，保留路径等设置；操作不可撤销，建议先导出备份。
        </p>
        <button
          type="button"
          data-testid="settings-reset"
          onClick={() => {
            setResetOpen(true);
            setResetStatus(null);
            setResetError(null);
          }}
          disabled={resetting}
          className="rounded border border-red-400 px-4 py-2 text-sm text-red-700 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {resetting ? '正在重置…' : '重置学习数据'}
        </button>
        {resetStatus && (
          <p role="status" data-testid="settings-reset-status" className="text-sm text-green-700">
            {resetStatus}
          </p>
        )}
        {resetError && (
          <p role="alert" data-testid="settings-reset-error" className="text-sm text-red-600">
            重置失败：{resetError}
          </p>
        )}
      </article>

      <p className="text-xs text-slate-500">
        成长教练 Agent 消费的 content-pack.json 位于仓库根目录，由 <code>npm run content:build</code> 生成，不随
        dist 发布。
      </p>

      <ConfirmDialog
        open={resetOpen}
        title="重置学习数据"
        message="确认清空全部学习记录？设置会保留。"
        confirmText={resetting ? '正在重置…' : '确认重置'}
        cancelText="取消"
        variant="danger"
        onConfirm={handleReset}
        onCancel={() => setResetOpen(false)}
      />
    </section>
  );
}
