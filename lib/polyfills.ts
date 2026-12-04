// GramJS (browserify shims) এর জন্য global Buffer/process
import { Buffer } from 'buffer';
import processShim from 'process';

const g = globalThis as any;
g.Buffer = Buffer;
const p: any = processShim;
p.browser = true;
if (!p.version) p.version = '';
if (!p.env) p.env = {};
g.process = p;
if (!g.global) g.global = g;
