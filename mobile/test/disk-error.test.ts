import { describe, expect, it } from 'vitest';

import { diskErrorCode } from '../src/services/disk-error';

describe('diskErrorCode', () => {
  it('membedakan ruang habis dari izin ditolak', () => {
    expect(diskErrorCode(new Error('ENOSPC: No space left on device'))).toBe('NO_SPACE');
    expect(diskErrorCode(new Error('write failed: ENOSPC (No space left on device)'))).toBe('NO_SPACE');
    expect(diskErrorCode(new Error('EACCES: permission denied'))).toBe('NO_ACCESS');
    expect(diskErrorCode(new Error('Permission denied'))).toBe('NO_ACCESS');
  });

  it('memberi kegagalan simpan generik untuk sebab lain', () => {
    expect(diskErrorCode(new Error('EBUSY'))).toBe('SAVE_FAILED');
    expect(diskErrorCode('unknown')).toBe('SAVE_FAILED');
  });
});
