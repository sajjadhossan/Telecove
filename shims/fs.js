// Metro/RN-এ Node `fs`-এর সীমিত শিম — শুধু GramJS আপলোডার যেটুকু ব্যবহার করে।
// GramJS বড় ফাইল টুকরো টুকরো পড়তে fs.promises.open/readFile/stat ব্যবহার করে;
// এখানে সেগুলো Expo FileSystem-এর File/FileHandle দিয়ে পড়া হয়, ফলে
// content:// (SAF/MediaStore) URI এবং file:// দুই জায়গার ফাইলই কাজ করে।
const { File, FileMode } = require('expo-file-system');
const { Buffer } = require('buffer');

function statOf(path) {
  const f = new File(path);
  const size = f.size || 0;
  const mtimeMs = f.lastModified || 0;
  return {
    size,
    mtimeMs,
    mtime: new Date(mtimeMs || 0),
    isFile: () => true,
    isDirectory: () => false,
  };
}

const promises = {
  async readFile(path) {
    // সম্পূর্ণ ফাইল বাফারে (ছোট ফাইল: <২০MB) — GramJS এভাবেই পড়ে
    return Buffer.from(new File(path).bytesSync());
  },
  async stat(path) {
    return statOf(path);
  },
  async lstat(path) {
    return statOf(path);
  },
  async open(path, mode) {
    const handle = new File(path).open(mode === 'w' ? FileMode.WriteOnly : FileMode.ReadOnly);
    return {
      // Node-এর FileHandle.read(buffer, offset, length, position)
      async read(buffer, bufferOffset, length, position) {
        if (position !== null && position !== undefined) handle.offset = Number(position);
        const bytes = handle.readBytes(length);
        buffer.set(bytes, bufferOffset);
        return { bytesRead: bytes.length, buffer };
      },
      async close() {
        try {
          handle.close();
        } catch {
          // ইতিমধ্যে বন্ধ
        }
      },
      async stat() {
        return statOf(path);
      },
      get offset() {
        return handle.offset;
      },
      get size() {
        return handle.size;
      },
    };
  },
};

// downloads.js শুধু `downloadMedia(..., { outputFile })`-এ ব্যবহার করে;
// অ্যাপে ডাউনলোড ব্লব হিসেবে হয়, তাই এখানে দরকার নেই।
function createWriteStream() {
  throw new Error('ফাইল-স্ট্রিম সাপোর্ট নেই — blob হিসেবে ডাউনলোড করুন');
}

module.exports = { promises, createWriteStream };
