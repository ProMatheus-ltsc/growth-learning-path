// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { EmptyState } from '@shared/core/components/EmptyState';
import { LoadingSpinner } from '@shared/core/components/LoadingSpinner';
import { ConfirmDialog } from '@shared/core/components/ConfirmDialog';
import { ToastContainer } from '@shared/core/components/Toast';
import { ToastProvider, useToast } from '@shared/core/hooks/useToast';

afterEach(() => {
  cleanup();
});

function ToastHarness() {
  const { showToast } = useToast();
  return (
    <div>
      <button type="button" onClick={() => showToast('保存成功', 'success', 0)}>
        成功
      </button>
      <button type="button" onClick={() => showToast('保存失败', 'error', 0)}>
        失败
      </button>
    </div>
  );
}

describe('@shared/core 反馈组件', () => {
  it('Toast 成功用 role=status、错误用 role=alert，并显示消息', () => {
    render(
      <ToastProvider>
        <ToastHarness />
        <ToastContainer />
      </ToastProvider>,
    );

    fireEvent.click(screen.getByText('成功'));
    const successText = screen.getByText('保存成功');
    expect(successText.closest('[role="status"]')).not.toBeNull();

    fireEvent.click(screen.getByText('失败'));
    const errorText = screen.getByText('保存失败');
    expect(errorText.closest('[role="alert"]')).not.toBeNull();
  });

  it('LoadingSpinner 带 role=status 与默认文案', () => {
    render(<LoadingSpinner />);
    const status = screen.getByRole('status');
    expect(status.textContent).toContain('加载中...');
  });

  it('EmptyState 渲染标题与描述', () => {
    render(<EmptyState title="暂无数据" description="稍后再试" />);
    expect(screen.getByText('暂无数据')).toBeTruthy();
    expect(screen.getByText('稍后再试')).toBeTruthy();
  });

  it('ConfirmDialog 关闭时不渲染，打开时聚焦确认并可取消/确认', () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    const { rerender } = render(
      <ConfirmDialog
        open={false}
        title="重置学习数据"
        message="确认清空全部学习记录？设置会保留。"
        confirmText="确认重置"
        onConfirm={onConfirm}
        onCancel={onCancel}
      />,
    );
    expect(screen.queryByRole('dialog')).toBeNull();

    rerender(
      <ConfirmDialog
        open
        title="重置学习数据"
        message="确认清空全部学习记录？设置会保留。"
        confirmText="确认重置"
        onConfirm={onConfirm}
        onCancel={onCancel}
      />,
    );
    const dialog = screen.getByRole('dialog');
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(dialog.getAttribute('aria-label')).toBe('重置学习数据');
    expect(document.activeElement).toBe(screen.getByText('确认重置').closest('button'));

    fireEvent.click(screen.getByText('取消'));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();

    fireEvent.click(screen.getByText('确认重置'));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
});
