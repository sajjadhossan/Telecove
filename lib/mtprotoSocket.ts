// ─── GramJS-এর জন্য WebSocket সকেট (React Native + web দুই জায়গায় চলে) ───
// GramJS ব্রাউজার মোডে `wss://<web-dc-host>:443/apiws` ব্যবহার করে। ডিফল্ট `websocket`
// প্যাকেজটা RN-এ চলে না (Node-নির্ভর), তাই global WebSocket দিয়ে একই ইন্টারফেস বানানো।
import { Buffer } from 'buffer';

const closeError = new Error('WebSocket বন্ধ হয়ে গেছে');

/** GramJS যা চায়: connect / read / readExactly / write / close */
export class MtWebSocket {
  private client?: WebSocket;
  private stream: Buffer = Buffer.alloc(0);
  private closed = true;
  private canRead?: Promise<boolean>;
  private resolveRead?: (v: boolean) => void;
  url = '';

  // GramJS `new socket(proxy)` করে — proxy এখানে ব্যবহার হয় না
  constructor(_proxy?: any) {}

  static buildUrl(host: string, port: number, testServers = false): string {
    const scheme = port === 443 ? 'wss' : 'ws';
    return `${scheme}://${host}:${port}/apiws${testServers ? '_test' : ''}`;
  }

  async connect(port: number, host: string, testServers = false): Promise<this> {
    this.stream = Buffer.alloc(0);
    this.closed = false;
    this.canRead = new Promise<boolean>((resolve) => {
      this.resolveRead = resolve;
    });
    this.url = MtWebSocket.buildUrl(host, port, testServers);

    const ws = new WebSocket(this.url, 'binary');
    try {
      (ws as any).binaryType = 'arraybuffer';
    } catch {
      // কিছু ইঞ্জিনে binaryType সেট করা যায় না — onmessage-এ হ্যান্ডেল করা হয়
    }
    this.client = ws;

    // নেটওয়ার্ক "ফাঁকা" থাকলে RN-এর WebSocket অনির্দিষ্টকাল ঝুলে থাকে — একটাই
    // নির্ভরযোগ্য সমাধান: নিজের টাইমআউট। ১৫ সেকেন্ডে না খুললে পরিষ্কার বাংলা error।
    return new Promise<this>((resolve, reject) => {
      let settled = false;
      const finish = (fn: () => void) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        fn();
      };
      const timer = setTimeout(() => {
        finish(() => {
          this.closed = true;
          this.resolveRead?.(false);
          try {
            ws.close();
          } catch {
            // ইতিমধ্যে বন্ধ
          }
          reject(new Error('Telegram-এর সাথে সংযোগ সময় শেষ (WebSocket timeout) — ইন্টারনেট বদলে আবার চেষ্টা করুন'));
        });
      }, 15000);

      ws.onopen = () => {
        finish(() => {
          this.receive();
          resolve(this);
        });
      };
      ws.onerror = () => {
        finish(() => reject(new Error(`Telegram-এ WebSocket সংযোগ ব্যর্থ (${this.url})`)));
      };
      ws.onclose = () => {
        this.closed = true;
        this.resolveRead?.(false);
        finish(() => reject(new Error(`Telegram সংযোগ বন্ধ হয়ে গেছে (${this.url})`)));
      };
    });
  }

  private push(buf: Buffer) {
    this.stream = Buffer.concat([this.stream, buf]);
    this.resolveRead?.(true);
  }

  private receive() {
    const ws = this.client;
    if (!ws) return;
    ws.onmessage = (event: any) => {
      const data = event?.data;
      if (data instanceof ArrayBuffer) {
        this.push(Buffer.from(new Uint8Array(data)));
      } else if (typeof data === 'string') {
        this.push(Buffer.from(data, 'binary'));
      } else if (data && typeof data.arrayBuffer === 'function') {
        // কিছু WebView/ইঞ্জিনে Blob আসে
        void data.arrayBuffer().then((ab: ArrayBuffer) => this.push(Buffer.from(new Uint8Array(ab))));
      } else if (data) {
        this.push(Buffer.from(data));
      }
    };
  }

  async read(number: number): Promise<Buffer> {
    if (this.closed) throw closeError;
    await this.canRead;
    if (this.closed) throw closeError;
    const toReturn = this.stream.subarray(0, number);
    this.stream = Buffer.from(this.stream.subarray(number));
    if (this.stream.length === 0) {
      this.canRead = new Promise<boolean>((resolve) => {
        this.resolveRead = resolve;
      });
    }
    return Buffer.from(toReturn);
  }

  async readExactly(number: number): Promise<Buffer> {
    let readData = Buffer.alloc(0);
    let remaining = number;
    while (remaining > 0) {
      const thisTime = await this.read(remaining);
      if (!thisTime.length) throw closeError;
      readData = Buffer.concat([readData, thisTime]);
      remaining -= thisTime.length;
    }
    return readData;
  }

  async readAll(): Promise<Buffer> {
    if (this.closed) throw closeError;
    await this.canRead;
    const toReturn = this.stream;
    this.stream = Buffer.alloc(0);
    this.canRead = new Promise<boolean>((resolve) => {
      this.resolveRead = resolve;
    });
    return toReturn;
  }

  write(data: Buffer | Uint8Array): void {
    if (this.closed || !this.client) throw closeError;
    const u8 = data instanceof Uint8Array ? data : Buffer.from(data as any);
    // RN WebSocket ArrayBuffer চায় — Buffer.slice নয় (shared memory নয়)
    const ab = u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength);
    this.client.send(ab as ArrayBuffer);
  }

  async close(): Promise<void> {
    this.closed = true;
    try {
      this.client?.close();
    } catch {
      // ইতিমধ্যে বন্ধ
    }
    this.resolveRead?.(false);
  }

  toString(): string {
    return 'MtWebSocket';
  }
}
