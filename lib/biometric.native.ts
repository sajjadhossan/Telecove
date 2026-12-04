import * as LocalAuthentication from 'expo-local-authentication';

// নেটিভে ফিঙ্গারপ্রিন্ট/ফেস আইডি — হার্ডওয়্যার ও এনরোলমেন্ট চেকসহ
export async function biometricSupported(): Promise<boolean> {
  try {
    const hw = await LocalAuthentication.hasHardwareAsync();
    if (!hw) return false;
    return await LocalAuthentication.isEnrolledAsync();
  } catch {
    return false;
  }
}

export async function biometricLabel(): Promise<string> {
  try {
    const types = await LocalAuthentication.supportedAuthenticationTypesAsync();
    if (types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION)) return 'ফেস আইডি';
    if (types.includes(LocalAuthentication.AuthenticationType.FINGERPRINT)) return 'ফিঙ্গারপ্রিন্ট';
    return 'বায়োমেট্রিক';
  } catch {
    return 'বায়োমেট্রিক';
  }
}

export async function authenticateBiometric(): Promise<boolean> {
  try {
    const r = await LocalAuthentication.authenticateAsync({
      promptMessage: 'টেলিকোভ আনলক করুন',
      cancelLabel: 'বাতিল',
      disableDeviceFallback: false,
    });
    return r.success;
  } catch {
    return false;
  }
}
