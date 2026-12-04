import type { ApiCreds } from './apiCreds';

// নেটিভে ব্রাউজার-WebSocket MTProto নেই; ফোন-লগইন ওয়েবে চলবে, নেটিভে বট-লগইন ব্যবহার করুন
const unsupported = () => {
  throw new Error('নেটিভ বিল্ডে ফোন-লগইন সমর্থিত নয় — বট টোকেন দিয়ে লগইন করুন');
};

export async function directSendCode(_c: ApiCreds, _p: string): Promise<{ phoneCodeHash: string }> {
  return unsupported();
}
export async function directSignIn(_c: ApiCreds, _p: string, _code: string, _h: string): Promise<any> {
  return unsupported();
}
export async function directPassword(_c: ApiCreds, _t: string, _pw: string): Promise<any> {
  return unsupported();
}
export async function directUpload(_c: ApiCreds, _s: string, _b: Blob, _n: string, _op: any, _sa: any): Promise<{ msgId: number; size: number; chat: 'vault' | 'me'; fileId: string; chatId?: number }> {
  return unsupported();
}
export async function directDownload(_c: ApiCreds, _s: string, _m: string | number, _n: string, _op: any, _sa: any, _pol?: string): Promise<{ status: string; name: string }> {
  return unsupported();
}
export async function directDelete(_c: ApiCreds, _s: string, _ids: (string | number)[]): Promise<void> {
  return unsupported();
}
export async function directList(_c: ApiCreds, _s: string, _l?: number): Promise<{ msgId: number; name: string; size: number; date: number; fileId: string; chat: 'vault' | 'me'; chatId?: number }[]> {
  return unsupported();
}
