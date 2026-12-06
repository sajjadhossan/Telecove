import type { ScanPermission, SourceFile } from './types';

// ওয়েবে পুরো ডিভাইস স্টোরেজ স্ক্যান নেই — ফাইল পিকার/ফোল্ডার ওয়াচই আসল পথ

export interface DeviceFolder {
  name: string;
  path: string;
  count: number;
  size: number;
  hidden: number;
}

export interface DeviceScanResult {
  rootName: string;
  rootUri: string;
  source: 'full' | 'saf';
  files: SourceFile[];
  folders: DeviceFolder[];
  hiddenCount: number;
  inaccessible: { path: string; reason: string }[];
  permissions: ScanPermission[];
  truncated: boolean;
  at: number;
}

export function deviceScanSupported(): boolean {
  return false;
}

export async function getDeviceRootInfo(): Promise<{ uri: string; name: string } | null> {
  return null;
}

export async function pickDeviceRoot(): Promise<{ ok: boolean; uri?: string; name?: string; error?: string }> {
  return { ok: false, error: 'শুধু Android-এ সাপোর্টেড' };
}

export async function forgetDeviceRoot(): Promise<void> {}

export async function hasAllFilesAccess(): Promise<boolean> {
  return false;
}

export async function openAllFilesAccessSettings(): Promise<boolean> {
  return false;
}

export function getLastDeviceScan(): DeviceScanResult | null {
  return null;
}

export async function scanDeviceRoot(_opts?: { maxFiles?: number; maxDepth?: number; mode?: 'auto' | 'full' | 'saf' }): Promise<DeviceScanResult> {
  return {
    rootName: '',
    rootUri: '',
    source: 'saf',
    files: [],
    folders: [],
    hiddenCount: 0,
    inaccessible: [],
    permissions: [{ label: 'ডিভাইস স্টোরেজ', granted: false, note: 'ওয়েবে অসমর্থিত — ফাইল পিকার/ফোল্ডার ওয়াচ ব্যবহার করুন' }],
    truncated: false,
    at: Date.now(),
  };
}
