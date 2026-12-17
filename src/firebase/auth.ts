import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  RecaptchaVerifier,
  signInWithPhoneNumber,
  ConfirmationResult,
  getIdTokenResult,
} from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db, googleProvider } from './config';

export const BOOTSTRAP_ADMIN_EMAIL = 'amiralikamali284@gmail.com';

export interface AuthState {
  ready: boolean;
  user: User | null;
  isAdmin: boolean;
  adminSource: 'claim' | 'registry' | 'bootstrap' | null;
}

let activeRecaptcha: RecaptchaVerifier | null = null;
let pendingConfirmation: ConfirmationResult | null = null;

export function normalizeIranPhoneToE164(raw: string): string | null {
  const en = String(raw || '')
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[\s\-()]/g, '')
    .trim();

  if (/^09\d{9}$/.test(en)) return `+98${en.slice(1)}`;
  if (/^989\d{9}$/.test(en)) return `+${en}`;
  if (/^\+989\d{9}$/.test(en)) return en;
  if (/^\+\d{10,15}$/.test(en)) return en;
  return null;
}

export function e164ToLocalIranPhone(raw: string | null | undefined): string {
  const s = String(raw || '').trim();
  if (/^\+989\d{9}$/.test(s)) return `0${s.slice(3)}`;
  return s;
}

export async function resolveAdminRole(user: User | null, forceRefresh = false): Promise<{
  isAdmin: boolean;
  source: 'claim' | 'registry' | 'bootstrap' | null;
}> {
  if (!user) return { isAdmin: false, source: null };

  try {
    const tokenResult = await getIdTokenResult(user, forceRefresh);
    if (tokenResult.claims?.admin === true || tokenResult.claims?.role === 'admin') {
      return { isAdmin: true, source: 'claim' };
    }
  } catch {
    // Ignore token refresh errors and continue checking registry
  }

  if (
    user.email &&
    user.email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase() &&
    user.emailVerified
  ) {
    return { isAdmin: true, source: 'bootstrap' };
  }

  try {
    const adminDoc = await getDoc(doc(db, 'admins', user.uid));
    if (adminDoc.exists()) {
      return { isAdmin: true, source: 'registry' };
    }
  } catch {
    // Non-admins may receive permission denied when checking registry
  }

  return { isAdmin: false, source: null };
}

export function subscribeAuth(callback: (state: AuthState) => void): () => void {
  return onAuthStateChanged(auth, async (user) => {
    if (!user) {
      callback({ ready: true, user: null, isAdmin: false, adminSource: null });
      return;
    }
    const role = await resolveAdminRole(user, false);
    callback({
      ready: true,
      user,
      isAdmin: role.isAdmin,
      adminSource: role.source,
    });
  });
}

export async function loginWithGoogle(): Promise<User> {
  const cred = await signInWithPopup(auth, googleProvider);
  return cred.user;
}

export function clearRecaptcha(): void {
  if (activeRecaptcha) {
    try {
      activeRecaptcha.clear();
    } catch {
      // ignore
    }
    activeRecaptcha = null;
  }
  pendingConfirmation = null;
}

export async function sendPhoneOtpCode(rawPhone: string, containerId = 'ps-recaptcha'): Promise<string> {
  const e164 = normalizeIranPhoneToE164(rawPhone);
  if (!e164) {
    throw new Error('شماره موبایل معتبر نیست (مثال: 09123456789)');
  }

  clearRecaptcha();
  const el = document.getElementById(containerId);
  if (!el) {
    throw new Error('محفظه reCAPTCHA پیدا نشد');
  }

  activeRecaptcha = new RecaptchaVerifier(auth, containerId, {
    size: 'invisible',
  });

  try {
    pendingConfirmation = await signInWithPhoneNumber(auth, e164, activeRecaptcha);
    return e164;
  } catch (err) {
    clearRecaptcha();
    throw err;
  }
}

export async function confirmPhoneOtpCode(code: string): Promise<User> {
  if (!pendingConfirmation) {
    throw new Error('ابتدا درخواست ارسال کد پیامکی را بزنید');
  }
  const clean = String(code || '')
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .trim();
  if (!/^\d{4,8}$/.test(clean)) {
    throw new Error('کد تأیید باید عددی و ۶ رقمی باشد');
  }
  const cred = await pendingConfirmation.confirm(clean);
  clearRecaptcha();
  return cred.user;
}

export async function logoutUser(): Promise<void> {
  clearRecaptcha();
  await signOut(auth);
}

export function mapAuthErrorMessage(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err || '');
  if (msg.includes('auth/operation-not-allowed')) {
    return 'ورود با شماره موبایل هنوز در Firebase Console -> Authentication -> Sign-in method فعال نشده است. می‌توانید موقتاً با گوگل وارد شوید یا Phone Auth را در کنسول فعال کنید.';
  }
  if (msg.includes('auth/unauthorized-domain')) {
    return 'این دامنه در Firebase Console -> Authentication -> Settings -> Authorized domains ثبت نشده است.';
  }
  if (msg.includes('auth/billing-not-enabled')) {
    return 'ارسال پیامک در Firebase Phone Auth نیاز به فعال‌سازی پلن Blaze یا استفاده از شماره آزمایشی در کنسول Firebase دارد.';
  }
  if (msg.includes('auth/invalid-verification-code')) {
    return 'کد تأیید واردشده نادرست است.';
  }
  if (msg.includes('auth/code-expired')) {
    return 'کد تأیید منقضی شده است؛ لطفاً دوباره درخواست دهید.';
  }
  if (msg.includes('auth/too-many-requests')) {
    return 'تعداد درخواست‌ها زیاد است؛ چند دقیقه صبر کنید.';
  }
  if (msg.includes('auth/popup-closed-by-user')) {
    return 'پنجره ورود بسته شد.';
  }
  if (msg.includes('auth/popup-blocked')) {
    return 'مرورگر پنجره ورود را مسدود کرد؛ لطفاً اجازه Popup بدهید.';
  }
  return msg || 'خطا در احراز هویت';
}
