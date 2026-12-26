import { OFFLINE_LABEL, TAGLINE_ID, getAppIdentity } from '@flipfile/shared';
import { contextBridge, ipcRenderer, webUtils } from 'electron';

import type { FlipfileApi, ProgressEvent } from '../common/api';

const api: FlipfileApi = {
  identity: getAppIdentity(),
  offlineLabel: OFFLINE_LABEL,
  tagline: TAGLINE_ID,
  pickFiles: (tool) => ipcRenderer.invoke('flipfile:pick', tool),
  pickAnyFiles: () => ipcRenderer.invoke('flipfile:pick-any'),
  addPaths: (paths) => ipcRenderer.invoke('flipfile:add-paths', paths),
  removeFile: (id) => ipcRenderer.invoke('flipfile:remove', id),
  readPreview: (id) => ipcRenderer.invoke('flipfile:preview', id),
  readImageInfo: (id) => ipcRenderer.invoke('flipfile:image-info', id),
  getPathForFile: (file) => webUtils.getPathForFile(file),
  runImageJob: (tool, fileIds, options) =>
    ipcRenderer.invoke('flipfile:run-image', tool, fileIds, options),
  runImagesToPdf: (payload) => ipcRenderer.invoke('flipfile:run-images-to-pdf', payload),
  runMerge: (payload) => ipcRenderer.invoke('flipfile:run-merge', payload),
  runSplit: (payload) => ipcRenderer.invoke('flipfile:run-split', payload),
  runRotate: (payload) => ipcRenderer.invoke('flipfile:run-rotate', payload),
  cancelJob: () => ipcRenderer.invoke('flipfile:cancel'),
  storeRendered: (payload) => ipcRenderer.invoke('flipfile:store-rendered', payload),
  saveOutputs: (outputIds) => ipcRenderer.invoke('flipfile:save', outputIds),
  revealSaved: () => ipcRenderer.invoke('flipfile:reveal'),
  resetSession: () => ipcRenderer.invoke('flipfile:reset'),
  readPdfBytes: (fileId) => ipcRenderer.invoke('flipfile:read-pdf', fileId),
  onProgress: (listener) => {
    const handler = (_event: unknown, payload: ProgressEvent) => listener(payload);
    ipcRenderer.on('flipfile:progress', handler);
    return () => {
      ipcRenderer.removeListener('flipfile:progress', handler);
    };
  },
};

contextBridge.exposeInMainWorld('flipfile', api);
