// 录音能力检测（F-005 failureModes）：voice 模式在缺少 MediaRecorder 或
// navigator.mediaDevices.getUserMedia 时降级为文本作答并提示；本页只做能力检测，
// 不实际采集音频，输入始终写入文本笔记（契约 3.2「Subjective / Task」）。
export interface VoiceCapability {
  supported: boolean;
  /** 不支持时的原因文案（页面直接展示）；支持时为 null */
  reason: string | null;
}

type Scope = Record<string, unknown>;

function defaultScope(): Scope | undefined {
  return typeof window === 'undefined' ? undefined : (window as unknown as Scope);
}

/** 同步检测当前环境是否具备录音能力；可注入 scope 便于单测。 */
export function detectVoiceCapability(scope: Scope | undefined = defaultScope()): VoiceCapability {
  if (!scope) {
    return { supported: false, reason: '当前环境没有浏览器窗口' };
  }
  const navigatorValue = scope.navigator;
  if (typeof navigatorValue !== 'object' || navigatorValue === null) {
    return { supported: false, reason: '当前环境没有 navigator' };
  }
  const mediaDevices = (navigatorValue as Scope).mediaDevices;
  if (
    typeof mediaDevices !== 'object' ||
    mediaDevices === null ||
    typeof (mediaDevices as Scope).getUserMedia !== 'function'
  ) {
    return { supported: false, reason: '浏览器未提供麦克风接口（navigator.mediaDevices.getUserMedia）' };
  }
  if (typeof scope.MediaRecorder !== 'function') {
    return { supported: false, reason: '浏览器不支持 MediaRecorder' };
  }
  return { supported: true, reason: null };
}
