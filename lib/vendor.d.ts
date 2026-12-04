// `process` প্যাকেজটি নিজে TypeScript টাইপ দেয় না — শুধু রানটাইম শিম।
declare module 'process';

// Expo বিল্ড-টাইমে EXPO_PUBLIC_* env inline করে
declare const process: { env: Record<string, string | undefined> };
