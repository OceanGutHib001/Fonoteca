import { registerPlugin } from '@capacitor/core';

export interface NativeAudioFile {
  uri: string;
  name: string;
  relativePath: string;
  size: number;
  lastModified: number;
}

export interface FolderPickerPlugin {
  pickFolder(): Promise<{ rootName: string; files: NativeAudioFile[] }>;
  copyToCache(options: { uri: string; name: string }): Promise<{ path: string }>;
  removeCached(options: { path: string }): Promise<void>;
}

export const FolderPicker = registerPlugin<FolderPickerPlugin>('FolderPicker');
