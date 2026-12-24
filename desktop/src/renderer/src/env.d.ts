import type { FlipfileApi } from '../../common/api';

declare global {
  interface Window {
    flipfile: FlipfileApi;
  }
}

export {};
