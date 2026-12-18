import { describe, expect, it } from 'vitest';
import { detectVoiceCapability } from '../src/lib/voice';

const getUserMedia = () => Promise.reject(new Error('not used'));

describe('voice: 录音能力检测', () => {
  it('无浏览器环境时降级', () => {
    expect(detectVoiceCapability(undefined)).toEqual({
      supported: false,
      reason: '当前环境没有浏览器窗口',
    });
  });

  it('缺 navigator 时降级', () => {
    expect(detectVoiceCapability({})).toMatchObject({ supported: false });
  });

  it('缺 mediaDevices.getUserMedia 时降级', () => {
    expect(detectVoiceCapability({ navigator: {} })).toMatchObject({
      supported: false,
      reason: expect.stringContaining('getUserMedia'),
    });
    expect(detectVoiceCapability({ navigator: { mediaDevices: {} } })).toMatchObject({
      supported: false,
    });
  });

  it('缺 MediaRecorder 时降级并给出原因', () => {
    expect(
      detectVoiceCapability({ navigator: { mediaDevices: { getUserMedia } } }),
    ).toEqual({
      supported: false,
      reason: '浏览器不支持 MediaRecorder',
    });
  });

  it('三项能力齐全时可用', () => {
    expect(
      detectVoiceCapability({
        navigator: { mediaDevices: { getUserMedia } },
        MediaRecorder: class MediaRecorder {},
      }),
    ).toEqual({ supported: true, reason: null });
  });
});
