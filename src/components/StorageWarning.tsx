import { useEffect, useState } from 'react';
import { getProgressStore, isStorageDegraded } from '../storage';

// 挂载后探测一次本地存储（触发惰性后端初始化），再读取降级标志（契约 3.3）
export default function StorageWarning() {
  const [storageWarning, setStorageWarning] = useState(false);

  useEffect(() => {
    let alive = true;
    getProgressStore()
      .getSetting('path')
      .catch(() => undefined)
      .then(() => {
        if (alive) setStorageWarning(isStorageDegraded());
      });
    return () => {
      alive = false;
    };
  }, []);

  if (!storageWarning) return null;

  return (
    <div
      data-testid="storage-warning"
      role="alert"
      className="mb-4 rounded border border-amber-300 bg-amber-50 px-4 py-2 text-center text-sm text-amber-800"
    >
      本地存储不可用，进度不会保存（导出仍可用）
    </div>
  );
}
