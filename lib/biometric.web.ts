// ওয়েবে ব্রাউজার বায়োমেট্রিক প্লাটফর্ম-নির্ভর; এই বিল্ডে PIN-ই লক পদ্ধতি
export async function biometricSupported(): Promise<boolean> {
  return false;
}

export async function biometricLabel(): Promise<string> {
  return 'বায়োমেট্রিক';
}

export async function authenticateBiometric(): Promise<boolean> {
  return false;
}
