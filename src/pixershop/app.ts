import {
  AuthState,
  confirmPhoneOtpCode,
  e164ToLocalIranPhone,
  loginWithGoogle,
  logoutUser,
  mapAuthErrorMessage,
  sendPhoneOtpCode,
  subscribeAuth,
} from '../firebase/auth';
import { deleteStorageByUrl, uploadProductImage, uploadProductVideo } from '../firebase/storage';
import {
  AdminUser,
  AppNotification,
  CartItem,
  Coupon,
  DEFAULT_SETTINGS,
  Order,
  OrderStatus,
  Product,
  ProductReview,
  StoreSettings,
  UserProfile,
  activeProductPrice,
  addAdminRecord,
  addProductReview,
  applyBulkDiscount,
  createOrderTransaction,
  deleteCoupon,
  deleteOrder,
  deleteProduct,
  deleteProductReview,
  markNotificationRead,
  removeAdminRecord,
  saveCoupon,
  saveProduct,
  saveStoreSettings,
  sendBroadcastNotification,
  shownOldProductPrice,
  subscribeAdmins,
  subscribeAllOrders,
  subscribeAllUsers,
  subscribeCoupons,
  subscribeNotifications,
  subscribeProductReviews,
  subscribeProducts,
  subscribeSettings,
  subscribeUserOrders,
  subscribeUserProfile,
  toggleCoupon,
  toggleProductVisibility,
  updateOrderStatusTransaction,
  upsertUserProfile,
  validateCouponCode,
} from '../firebase/store';
import {
  inspectLegacyLocalStorage,
  migrateAdminLegacyData,
  syncLocalVisitorStateToCloudUser,
} from '../firebase/migration';
import { startViewer, stopViewer } from './webgl3d';

const THEMES: Record<string, [string, string, string]> = {
  purple: ['#8b5cf6', '#22d3ee', 'بنفش'],
  red: ['#ef4444', '#f59e0b', 'قرمز'],
  green: ['#10b981', '#22d3ee', 'سبز'],
  pink: ['#ec4899', '#8b5cf6', 'صورتی'],
};

const STATUS_LABELS: Record<OrderStatus, string> = {
  new: 'جدید',
  confirmed: 'تایید شده',
  shipped: 'ارسال شد',
  delivered: 'تحویل داده شد',
  canceled: 'لغو شد',
};

const MODELS: Record<string, string> = {
  auto: 'خودکار (بر اساس دسته)',
  headset: 'هدست',
  earbuds: 'ایرپاد / هندزفری',
  mouse: 'ماوس',
  keyboard: 'کیبورد',
  box: 'جعبه / بسته',
  none: 'بدون مدل سه‌بعدی',
};

const TINTS: [string, number][] = [
  ['مشکی', 0x1b1b26],
  ['سفید', 0xf2f2ff],
  ['قرمز', 0xe11d48],
  ['آبی', 0x2563eb],
  ['سبز', 0x16a34a],
  ['صورتی', 0xec4899],
  ['بنفش', 0x8b5cf6],
  ['زرد', 0xeab308],
  ['نارنجی', 0xf97316],
  ['طوسی', 0x6b7280],
  ['خاکستری', 0x6b7280],
  ['نقره', 0xc0c0d0],
  ['طلایی', 0xd4af37],
];

const SECS: [string, string][] = [
  ['hero', 'بنر اصلی'],
  ['feat', 'نوار ویژگی‌ها'],
  ['deals', '🏷 تخفیف‌دارها'],
  ['best', '🔥 پرفروش‌ها'],
  ['shop', 'محصولات'],
  ['recent', 'اخیراً دیده‌شده'],
  ['about', 'درباره ما'],
  ['faq', 'سوالات متداول'],
];

const MENU_DEF = [
  { t: 'محصولات', a: '#shop' },
  { t: 'درباره ما', a: '#about' },
  { t: 'سوالات متداول', a: '#faq' },
  { t: 'تماس با ما', a: '#contact' },
];

const PF: [string, number, number][] = [
  ['زیر ۵۰۰ هزار', 0, 500000],
  ['۵۰۰ هزار تا ۱ میلیون', 500000, 1000000],
  ['۱ تا ۲ میلیون', 1000000, 2000000],
  ['بالای ۲ میلیون', 2000000, 1e12],
];

const ICO: Record<string, string> = {
  cart: '<path d="M3 4h2.2l1.9 10.2h10.2L19.5 7H6"/><circle cx="9.5" cy="19" r="1.4"/><circle cx="16.5" cy="19" r="1.4"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h10"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  heart: '<path d="M12 20.5s-7.5-4.7-7.5-10.2A4.2 4.2 0 0112 7.7a4.2 4.2 0 017.5 2.6c0 5.5-7.5 10.2-7.5 10.2z"/>',
  cmp: '<path d="M7 7h11l-3-3M17 17H6l3 3"/>',
  user: '<circle cx="12" cy="8.5" r="3.5"/><path d="M5 20c.8-3.6 3.6-5.5 7-5.5s6.2 1.9 7 5.5"/>',
  moon: '<path d="M20 14.5A8 8 0 019.5 4a8 8 0 1010.5 10.5z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
};

const QR_URL = 'https://amiralikamali284-droid.github.io/Pixershop/';
const QR_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 41 41" shape-rendering="crispEdges" style="width:100%;height:auto;display:block"><rect width="41" height="41" fill="#fff"/><path fill="#000" d="M4 4h7v1h-7zM14 4h1v1h-1zM20 4h1v1h-1zM23 4h1v1h-1zM25 4h1v1h-1zM27 4h1v1h-1zM30 4h7v1h-7zM4 5h1v1h-1zM10 5h1v1h-1zM13 5h1v1h-1zM15 5h2v1h-2zM19 5h2v1h-2zM22 5h1v1h-1zM24 5h3v1h-3zM30 5h1v1h-1zM36 5h1v1h-1zM4 6h1v1h-1zM6 6h3v1h-3zM10 6h1v1h-1zM12 6h1v1h-1zM16 6h1v1h-1zM18 6h2v1h-2zM25 6h2v1h-2zM28 6h1v1h-1zM30 6h1v1h-1zM32 6h3v1h-3zM36 6h1v1h-1zM4 7h1v1h-1zM6 7h3v1h-3zM10 7h1v1h-1zM12 7h1v1h-1zM14 7h1v1h-1zM22 7h2v1h-2zM26 7h1v1h-1zM28 7h1v1h-1zM30 7h1v1h-1zM32 7h3v1h-3zM36 7h1v1h-1zM4 8h1v1h-1zM6 8h3v1h-3zM10 8h1v1h-1zM12 8h1v1h-1zM15 8h1v1h-1zM18 8h3v1h-3zM24 8h1v1h-1zM26 8h2v1h-2zM30 8h1v1h-1zM32 8h3v1h-3zM36 8h1v1h-1zM4 9h1v1h-1zM10 9h1v1h-1zM12 9h1v1h-1zM16 9h1v1h-1zM18 9h1v1h-1zM21 9h3v1h-3zM25 9h2v1h-2zM28 9h1v1h-1zM30 9h1v1h-1zM36 9h1v1h-1zM4 10h7v1h-7zM12 10h1v1h-1zM14 10h1v1h-1zM16 10h1v1h-1zM18 10h1v1h-1zM20 10h1v1h-1zM22 10h1v1h-1zM24 10h1v1h-1zM26 10h1v1h-1zM28 10h1v1h-1zM30 10h7v1h-7zM12 11h2v1h-2zM15 11h1v1h-1zM20 11h1v1h-1zM22 11h4v1h-4zM28 11h1v1h-1zM4 12h1v1h-1zM6 12h5v1h-5zM14 12h2v1h-2zM17 12h1v1h-1zM21 12h3v1h-3zM26 12h3v1h-3zM30 12h5v1h-5zM6 13h1v1h-1zM8 13h1v1h-1zM11 13h2v1h-2zM17 13h1v1h-1zM20 13h2v1h-2zM23 13h3v1h-3zM27 13h1v1h-1zM30 13h2v1h-2zM33 13h4v1h-4zM6 14h3v1h-3zM10 14h1v1h-1zM13 14h3v1h-3zM17 14h5v1h-5zM28 14h1v1h-1zM30 14h1v1h-1zM32 14h1v1h-1zM34 14h2v1h-2zM5 15h5v1h-5zM12 15h1v1h-1zM14 15h1v1h-1zM17 15h1v1h-1zM20 15h3v1h-3zM24 15h2v1h-2zM27 15h3v1h-3zM32 15h4v1h-4zM4 16h4v1h-4zM10 16h3v1h-3zM14 16h1v1h-1zM16 16h1v1h-1zM18 16h1v1h-1zM20 16h1v1h-1zM23 16h1v1h-1zM26 16h1v1h-1zM29 16h1v1h-1zM31 16h3v1h-3zM36 16h1v1h-1zM5 17h3v1h-3zM9 17h1v1h-1zM12 17h2v1h-2zM19 17h1v1h-1zM21 17h2v1h-2zM26 17h2v1h-2zM30 17h1v1h-1zM33 17h4v1h-4zM5 18h1v1h-1zM9 18h3v1h-3zM13 18h1v1h-1zM17 18h4v1h-4zM22 18h1v1h-1zM24 18h2v1h-2zM29 18h4v1h-4zM34 18h2v1h-2zM4 19h3v1h-3zM12 19h2v1h-2zM15 19h2v1h-2zM18 19h2v1h-2zM22 19h5v1h-5zM28 19h3v1h-3zM32 19h3v1h-3zM4 20h1v1h-1zM6 20h5v1h-5zM12 20h2v1h-2zM16 20h4v1h-4zM21 20h3v1h-3zM26 20h2v1h-2zM29 20h1v1h-1zM31 20h2v1h-2zM36 20h1v1h-1zM8 21h2v1h-2zM11 21h4v1h-4zM20 21h1v1h-1zM23 21h3v1h-3zM27 21h1v1h-1zM30 21h2v1h-2zM33 21h2v1h-2zM36 21h1v1h-1zM4 22h1v1h-1zM7 22h1v1h-1zM9 22h4v1h-4zM16 22h2v1h-2zM19 22h1v1h-1zM22 22h1v1h-1zM24 22h1v1h-1zM29 22h4v1h-4zM34 22h2v1h-2zM4 23h1v1h-1zM7 23h1v1h-1zM9 23h1v1h-1zM11 23h1v1h-1zM13 23h1v1h-1zM15 23h1v1h-1zM18 23h1v1h-1zM25 23h2v1h-2zM28 23h9v1h-9zM4 24h1v1h-1zM7 24h1v1h-1zM9 24h2v1h-2zM13 24h7v1h-7zM22 24h1v1h-1zM26 24h3v1h-3zM31 24h3v1h-3zM35 24h1v1h-1zM4 25h3v1h-3zM8 25h1v1h-1zM14 25h2v1h-2zM17 25h1v1h-1zM19 25h2v1h-2zM23 25h1v1h-1zM27 25h1v1h-1zM30 25h2v1h-2zM36 25h1v1h-1zM4 26h1v1h-1zM7 26h2v1h-2zM10 26h1v1h-1zM13 26h2v1h-2zM16 26h3v1h-3zM28 26h1v1h-1zM31 26h2v1h-2zM34 26h2v1h-2zM4 27h1v1h-1zM7 27h3v1h-3zM12 27h3v1h-3zM16 27h3v1h-3zM20 27h1v1h-1zM22 27h1v1h-1zM25 27h2v1h-2zM28 27h2v1h-2zM31 27h1v1h-1zM33 27h4v1h-4zM4 28h2v1h-2zM9 28h2v1h-2zM17 28h1v1h-1zM20 28h3v1h-3zM26 28h1v1h-1zM28 28h6v1h-6zM12 29h1v1h-1zM14 29h1v1h-1zM16 29h1v1h-1zM20 29h5v1h-5zM28 29h1v1h-1zM32 29h1v1h-1zM34 29h1v1h-1zM36 29h1v1h-1zM4 30h7v1h-7zM16 30h2v1h-2zM19 30h1v1h-1zM21 30h1v1h-1zM24 30h2v1h-2zM27 30h2v1h-2zM30 30h1v1h-1zM32 30h1v1h-1zM34 30h2v1h-2zM4 31h1v1h-1zM10 31h1v1h-1zM12 31h1v1h-1zM14 31h1v1h-1zM18 31h5v1h-5zM24 31h2v1h-2zM27 31h2v1h-2zM32 31h3v1h-3zM36 31h1v1h-1zM4 32h1v1h-1zM6 32h3v1h-3zM10 32h1v1h-1zM12 32h2v1h-2zM17 32h1v1h-1zM19 32h2v1h-2zM23 32h2v1h-2zM26 32h1v1h-1zM28 32h6v1h-6zM35 32h2v1h-2zM4 33h1v1h-1zM6 33h3v1h-3zM10 33h1v1h-1zM12 33h2v1h-2zM15 33h2v1h-2zM18 33h2v1h-2zM21 33h5v1h-5zM27 33h3v1h-3zM32 33h5v1h-5zM4 34h1v1h-1zM6 34h3v1h-3zM10 34h1v1h-1zM12 34h2v1h-2zM18 34h3v1h-3zM24 34h2v1h-2zM27 34h1v1h-1zM30 34h2v1h-2zM33 34h2v1h-2zM4 35h1v1h-1zM10 35h1v1h-1zM15 35h3v1h-3zM19 35h1v1h-1zM23 35h8v1h-8zM32 35h3v1h-3zM4 36h7v1h-7zM12 36h2v1h-2zM15 36h1v1h-1zM19 36h1v1h-1zM21 36h1v1h-1zM23 36h1v1h-1zM26 36h6v1h-6zM35 36h1v1h-1z"/></svg>';

// ==================== Live Cloud State ====================
let productsList: Product[] = [];
let storeSettings: StoreSettings = { ...DEFAULT_SETTINGS };
let userProfile: UserProfile | null = null;
let myOrders: Order[] = [];
let adminOrders: Order[] = [];
let adminCoupons: Coupon[] = [];
let adminUsersList: UserProfile[] = [];
let adminRegistry: AdminUser[] = [];
let notificationsList: AppNotification[] = [];
let activeDetailReviews: ProductReview[] = [];
let unsubReviews: (() => void) | null = null;

let authState: AuthState = {
  ready: false,
  user: null,
  isAdmin: false,
  adminSource: null,
};

let loadingShop = true;
let tabCur = 'stats';
let editId: string | null = null;
let editingTempProdId = '';
let tmpImgs: string[] = [];
let tmpVideo = '';
let imgUploadProgress: number | null = null;
let vidUploadProgress: number | null = null;
let cat = 'همه';
let ofs = 'all';
let ofq = '';
let userFilterQ = '';
let appliedCoupon: Coupon | null = null;
let stp = 7;
let alerted = false;
let curSheet = '';
let shown = 12;
let lastKey = '';
let hashDone = false;
let pendingCheckoutOrderId = '';
let authLoginTab: 'phone' | 'google' = 'phone';
let phoneOtpSentTo = '';
let guestAuthReturnToCart = false;
let deferredInstallPrompt: { prompt: () => void } | null = null;

const FL = { stock: false, deal: false, pf: '' };
const sel = { id: '', i: 0, v: '', td: false, vid: false };
let draft = { on: '', op: '', oa: '', oo: '', cc: '', pay: '' };

// ==================== Helpers ====================
const $ = <T extends Element = HTMLElement>(s: string) => document.querySelector(s) as T | null;
const esc = (s: unknown) =>
  String(s == null ? '' : s).replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] || c)
  );
const fa = (n: number) => Number(n || 0).toLocaleString('fa-IR');
const money = (n: number) => `${fa(n)} تومان`;
const p2 = (n: number) => (n < 10 ? '۰' : '') + fa(n);
const pf2 = (n: number) =>
  String(n < 10 ? `0${n}` : n).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);
const en = (s: unknown) =>
  String(s || '')
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .trim();
const norm = (x: unknown) =>
  String(x || '')
    .toLowerCase()
    .replace(/[يى]/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/[\u200c\u064b-\u065f]/g, '')
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));

function val(id: string): string {
  const e = document.getElementById(id) as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement | null;
  return e ? e.value.trim() : '';
}

function ic(n: string, on?: boolean): string {
  return `<svg viewBox="0 0 24 24" class="si${on ? ' f' : ''}">${ICO[n] || ''}</svg>`;
}

function toast(m: string): void {
  const t = document.createElement('div');
  t.className = 'toast';
  t.textContent = m;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 2600);
}

function copyText(t: string): void {
  try {
    navigator.clipboard.writeText(t).catch(() => {});
  } catch {
    // ignore
  }
}

function downloadFile(name: string, text: string, mime = 'application/json'): void {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: mime }));
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

function openExternalTab(url: string): void {
  const a = document.createElement('a');
  a.href = url;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  document.body.appendChild(a);
  a.click();
  a.remove();
}

function localRead<T>(k: string, d: T): T {
  try {
    const v = localStorage.getItem(`ps_${k}`);
    return v ? (JSON.parse(v) as T) : d;
  } catch {
    return d;
  }
}

function localWrite(k: string, v: unknown): void {
  try {
    localStorage.setItem(`ps_${k}`, JSON.stringify(v));
  } catch {
    // ignore
  }
}

function getCart(): CartItem[] {
  if (authState.user && userProfile) {
    return Array.isArray(userProfile.cart) ? userProfile.cart : [];
  }
  const c = localRead<CartItem[]>('cart', []);
  return Array.isArray(c) ? c : [];
}

async function saveCart(next: CartItem[]): Promise<void> {
  if (authState.user) {
    if (userProfile) userProfile = { ...userProfile, cart: next };
    await upsertUserProfile(authState.user.uid, { cart: next });
  } else {
    localWrite('cart', next);
  }
}

function getWish(): string[] {
  if (authState.user && userProfile) {
    return Array.isArray(userProfile.wish) ? userProfile.wish : [];
  }
  const w = localRead<Array<string | number>>('wish', []);
  return Array.isArray(w) ? w.map(String) : [];
}

async function saveWish(next: string[]): Promise<void> {
  if (authState.user) {
    if (userProfile) userProfile = { ...userProfile, wish: next };
    await upsertUserProfile(authState.user.uid, { wish: next });
  } else {
    localWrite('wish', next);
  }
}

function getRecent(): string[] {
  if (authState.user && userProfile) {
    return Array.isArray(userProfile.recent) ? userProfile.recent : [];
  }
  const r = localRead<Array<string | number>>('recent', []);
  return Array.isArray(r) ? r.map(String) : [];
}

async function pushRecent(id: string): Promise<void> {
  const next = [id, ...getRecent().filter((x) => x !== id)].slice(0, 8);
  if (authState.user) {
    if (userProfile) userProfile = { ...userProfile, recent: next };
    upsertUserProfile(authState.user.uid, { recent: next }).catch(() => {});
  } else {
    localWrite('recent', next);
  }
}

function getCmp(): string[] {
  const c = localRead<Array<string | number>>('cmp', []);
  return Array.isArray(c) ? c.map(String) : [];
}

function saveCmp(next: string[]): void {
  localWrite('cmp', next);
}

function findProduct(id: string): Product | undefined {
  return productsList.find(
    (x) => x.id === id || (x.legacyId !== undefined && String(x.legacyId) === id)
  );
}

function sheet(html: string, mode = '', keep = false): void {
  stopViewer();
  const pn = $('.panel');
  const st = pn ? pn.scrollTop : 0;
  curSheet = mode;
  const sc = $('#sc');
  const sh = $('#sheet');
  if (sc) sc.innerHTML = html;
  if (sh) sh.hidden = false;
  if (pn) pn.scrollTop = keep ? st : 0;
}

function closeSheet(): void {
  try {
    if (/^#p-/.test(location.hash)) {
      history.replaceState(null, '', location.pathname + location.search);
    }
  } catch {
    // ignore
  }
  if (unsubReviews) {
    unsubReviews();
    unsubReviews = null;
  }
  stopViewer();
  const sh = $('#sheet');
  if (sh) sh.hidden = true;
  curSheet = '';
}

function closeDrawer(): void {
  const dr = $('#drawer');
  const bk = $('#dbk');
  if (dr) dr.hidden = true;
  if (bk) bk.hidden = true;
}

// ==================== Theme & Brand ====================
function setTheme(t: 'light' | 'dark', save = true): void {
  if (t === 'light') document.documentElement.setAttribute('data-theme', 'light');
  else document.documentElement.removeAttribute('data-theme');
  const m = document.querySelector('meta[name=theme-color]');
  if (m) m.setAttribute('content', t === 'light' ? '#f4f4fb' : '#08080c');
  const btn = $('#thBtn');
  if (btn) btn.innerHTML = ic(t === 'light' ? 'sun' : 'moon');
  if (save) localWrite('theme', t);
}

function layoutOf(s: StoreSettings) {
  const cs = s.custom || [];
  const ids = SECS.map((x) => x[0]).concat(cs.map((c) => `c_${c.id}`));
  const seen: Record<string, number> = {};
  const l: { id: string; on: boolean }[] = [];
  (Array.isArray(s.layout) ? s.layout : []).forEach((x) => {
    if (x && ids.indexOf(x.id) > -1 && !seen[x.id]) {
      seen[x.id] = 1;
      l.push({ id: x.id, on: x.on !== false });
    }
  });
  ids.forEach((id) => {
    if (!seen[id]) l.push({ id, on: true });
  });
  return l;
}

function secName(id: string): string {
  const f = SECS.find((x) => x[0] === id);
  if (f) return f[1];
  const c = (storeSettings.custom || []).find((x) => `c_${x.id}` === id);
  return `✨ ${c ? c.title : id}`;
}

function applyLayout(s: StoreSettings): void {
  const ft = document.querySelector('footer');
  if (!ft) return;
  const cs = s.custom || [];
  cs.forEach((c) => {
    const id = `c_${c.id}`;
    let e = document.getElementById(id);
    if (!e) {
      e = document.createElement('section');
      e.id = id;
      e.className = 'cs rv show';
    }
    const href = /^https?:\/\//i.test(c.link || '') ? c.link! : `https://${c.link || ''}`;
    e.innerHTML =
      `<h2>${esc(c.title)}</h2>` +
      (c.text ? `<div class="about" style="white-space:pre-line">${esc(c.text)}</div>` : '') +
      (c.link && c.btn
        ? `<a class="btn" style="margin-top:10px" target="_blank" rel="noopener" href="${esc(href)}">${esc(c.btn)}</a>`
        : '');
    ft.before(e);
  });
  document.querySelectorAll('section.cs').forEach((e) => {
    if (!cs.some((c) => `c_${c.id}` === e.id)) e.remove();
  });
  layoutOf(s).forEach((x) => {
    const e = document.getElementById(x.id);
    if (!e) return;
    ft.before(e);
    if (x.on) e.removeAttribute('data-off');
    else e.setAttribute('data-off', '');
  });
}

function menuOf(s: StoreSettings) {
  return Array.isArray(s.menu) ? s.menu : MENU_DEF;
}

function renderMenu(): void {
  const el = $('#menuItems');
  if (!el) return;
  el.innerHTML = menuOf(storeSettings)
    .map((x, i) => `<a class="mi" href="#" data-mi="${i}">${esc(x.t)}</a>`)
    .join('');
}

function igUrl(x: string): string {
  const t = String(x || '').trim();
  return /^https?:\/\//i.test(t) ? t : `https://instagram.com/${t.replace(/[@\s/]/g, '')}`;
}

function waLink(n: string): string {
  let d = en(n).replace(/\D/g, '');
  if (d.charAt(0) === '0') d = `98${d.slice(1)}`;
  return `https://wa.me/${d}`;
}

function campTick(): void {
  const c = storeSettings.camp;
  const e = $('#camp');
  if (!e) return;
  if (!c || !c.text || !c.end || c.end <= Date.now()) {
    e.hidden = true;
    return;
  }
  const t = Math.floor((c.end - Date.now()) / 1000);
  const d = Math.floor(t / 86400);
  const h = Math.floor((t % 86400) / 3600);
  const m = Math.floor((t % 3600) / 60);
  e.hidden = false;
  const ct = $('#campt');
  const cc = $('#campc');
  if (ct) ct.textContent = c.text;
  if (cc) cc.textContent = (d ? `${fa(d)} روز و ` : '') + `${pf2(h)}:${pf2(m)}:${pf2(t % 60)}`;
}

function applyBrand(): void {
  const s = storeSettings;
  const t = THEMES[s.theme] || THEMES.purple;
  const r = document.documentElement.style;
  r.setProperty('--a', t[0]);
  r.setProperty('--b', t[1]);
  const logot = $('#logot');
  const spn = $('#spn');
  const fn = $('#fn');
  const h1 = $('#h1');
  const hp = $('#hp');
  if (logot) logot.textContent = s.name;
  if (spn) spn.textContent = s.name;
  if (fn) fn.textContent = s.name;
  if (h1) h1.textContent = s.title;
  if (hp) hp.textContent = s.sub;
  document.title = s.name;

  const an = $('#ann');
  if (an) {
    an.textContent = s.ann || '';
    an.hidden = !String(s.ann || '').trim();
  }
  const fb = $<HTMLAnchorElement>('#fab');
  if (fb) {
    const fh = s.tg ? `https://t.me/${s.tg}` : s.rb ? `https://rubika.ir/${s.rb}` : '';
    fb.hidden = !fh;
    if (fh) fb.href = fh;
  }
  const dn = $('#dn');
  if (dn) dn.textContent = s.name || 'PIXERSHOP';

  applyLayout(s);
  renderMenu();
  campTick();

  const ab = $('#about');
  if (ab) {
    ab.innerHTML =
      (s.shipInfo
        ? `<h2>🚚 ارسال، ضمانت و مرجوعی</h2><div class="about" style="white-space:pre-line">${esc(s.shipInfo)}</div>`
        : '') +
      (s.about ? `<h2>درباره ما</h2><div class="about">${esc(s.about)}</div>` : '');
  }

  const faqs = String(s.faq || '')
    .split('\n')
    .map((l) => {
      const i = l.indexOf('|');
      return i > 0 ? [l.slice(0, i).trim(), l.slice(i + 1).trim()] : null;
    })
    .filter((x): x is [string, string] => Boolean(x));
  const fq = $('#faq');
  if (fq) {
    fq.innerHTML = faqs.length
      ? `<h2>سوالات متداول</h2>${faqs
          .map((f) => `<details><summary>${esc(f[0])}</summary><p>${esc(f[1])}</p></details>`)
          .join('')}`
      : '';
  }

  let c = `<a class="btn s g" href="https://t.me/${esc(s.tg)}" target="_blank" rel="noopener">💬 تلگرام</a>`;
  if (s.rb) c += `<a class="btn s g" href="https://rubika.ir/${esc(s.rb)}" target="_blank" rel="noopener">🔵 روبیکا</a>`;
  c += `<button class="btn s g" data-act="qr">📱 QR سایت</button>`;
  if (s.ig) c += `<a class="btn s g" href="${esc(igUrl(s.ig))}" target="_blank" rel="noopener">📸 اینستاگرام</a>`;
  if (s.wa) c += `<a class="btn s g" href="${esc(waLink(s.wa))}" target="_blank" rel="noopener">🟢 واتساپ</a>`;
  if (s.phone) c += `<a class="btn s g" href="tel:${esc(en(s.phone))}">📞 تماس</a>`;
  const ct = $('#contact');
  if (ct) ct.innerHTML = c;
}

// ==================== 3D Hero Carousel ====================
const HC = {
  ang: 0,
  vel: 0.16,
  drag: false,
  moved: false,
  key: '',
  N: 6,
  st: 60,
  R: 120,
  raf: 0,
  vis: true,
  f: -1,
  items: [] as (Product | null)[],
};
const REDUCED = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function renderHero3d(): void {
  const ring = $('#ring');
  const box = $('#h3');
  if (!ring || !box) return;
  const ps = productsList.filter((p) => !p.hidden && p.imgs && p.imgs[0]).slice(0, 8);
  const key = ps.map((p) => `${p.id}:${p.imgs[0].length}`).join(',');
  if (key === HC.key && ring.children.length) return;
  HC.key = key;

  const N = Math.max(6, ps.length);
  const its: (Product | null)[] = [];
  for (let k = 0; k < N; k++) its.push(ps.length ? ps[k % ps.length] : null);
  const W = box.clientWidth || 360;
  const w = Math.round(Math.min(124, W * 0.3));
  const h = Math.round(w * 1.28);
  const R = Math.round(w / 2 / Math.tan(Math.PI / N) + w * 0.14);
  const logoSvg = ($('#logo svg') || {}).outerHTML || '';

  HC.N = N;
  HC.st = 360 / N;
  HC.R = R;
  HC.items = its;
  HC.f = -1;
  ring.style.setProperty('--w', `${w}px`);
  ring.style.setProperty('--h', `${h}px`);
  ring.style.setProperty('--st', `${HC.st}deg`);
  ring.style.setProperty('--r', `${R}px`);
  ring.innerHTML = its
    .map((p, i) =>
      p
        ? `<div class="c3" style="--i:${i}" data-pid="${esc(p.id)}"><img src="${esc(p.imgs[0])}" alt=""></div>`
        : `<div class="c3 lg" style="--i:${i}">${logoSvg}</div>`
    )
    .join('');

  if (!HC.raf) HC.raf = requestAnimationFrame(h3Frame);
}

function h3Frame(): void {
  HC.raf = requestAnimationFrame(h3Frame);
  const ring = $('#ring');
  if (!ring || !HC.vis || document.hidden) return;
  const base = REDUCED ? 0 : 0.16;
  if (!HC.drag) {
    HC.ang += HC.vel;
    HC.vel += (base - HC.vel) * 0.03;
  }
  ring.style.transform = `translateZ(${-HC.R}px) rotateX(-7deg) rotateY(${HC.ang}deg)`;
  const f = (((Math.round(-HC.ang / HC.st) % HC.N) + HC.N) % HC.N);
  if (f !== HC.f) {
    HC.f = f;
    const p = HC.items[f];
    const c = $('#hcap');
    if (c) {
      if (p) {
        c.hidden = false;
        c.setAttribute('data-id', p.id);
        c.textContent = `${p.name} · ${money(activeProductPrice(p))}`;
      } else {
        c.hidden = true;
      }
    }
  }
}

function initHeroPointer(): void {
  const box = $('#h3');
  if (!box) return;
  let x0 = 0;
  let xs = 0;
  box.addEventListener('pointerdown', (e) => {
    HC.drag = true;
    HC.moved = false;
    x0 = xs = e.clientX;
  });
  box.addEventListener('pointermove', (e) => {
    if (!HC.drag) return;
    const dx = e.clientX - xs;
    xs = e.clientX;
    if (Math.abs(e.clientX - x0) > 6) HC.moved = true;
    HC.ang += dx * 0.5;
    HC.vel = Math.max(-3, Math.min(3, dx * 0.5));
  });
  const up = (e: PointerEvent) => {
    if (!HC.drag) return;
    HC.drag = false;
    if (!HC.moved) {
      const c = (e.target as HTMLElement | null)?.closest('.c3[data-pid]') as HTMLElement | null;
      if (c && c.dataset.pid) detailView(c.dataset.pid);
    }
  };
  box.addEventListener('pointerup', up);
  box.addEventListener('pointercancel', () => {
    HC.drag = false;
  });
  box.addEventListener('pointerleave', () => {
    HC.drag = false;
  });
  const hero = $('#hero');
  if (hero && 'IntersectionObserver' in window) {
    new IntersectionObserver((en) => {
      HC.vis = en[0].isIntersecting;
    }).observe(hero);
  }
}

// ==================== Product Rendering & Countdown ====================
function saleOn(p: Product): boolean {
  return p.saleEnd > Date.now() && p.oldPrice > p.price;
}

function cdHtml(p: Product, big = false): string {
  return saleOn(p) ? `<div class="cd${big ? ' big' : ''}" data-end="${p.saleEnd}">⏳ <span></span></div>` : '';
}

function tickCountdowns(): void {
  const els = document.querySelectorAll('.cd[data-end]');
  const now = Date.now();
  let exp = false;
  els.forEach((e) => {
    const t = Number(e.getAttribute('data-end')) - now;
    if (t <= 0) {
      exp = true;
      return;
    }
    const s = Math.floor(t / 1000);
    const d = Math.floor(s / 86400);
    const h = Math.floor((s % 86400) / 3600);
    const m = Math.floor((s % 3600) / 60);
    const x = s % 60;
    if (e.lastChild) {
      e.lastChild.textContent = (d ? `${fa(d)} روز و ` : '') + `${p2(h)}:${p2(m)}:${p2(x)}`;
    }
  });
  if (exp) {
    renderShop();
    if (curSheet === 'detail') renderDetail(true);
    else if (curSheet === 'cart') cartView();
    else if (curSheet === 'wish') wishView();
  }
}

function pmedia(p: Product): string {
  return p.imgs && p.imgs[0]
    ? `<img loading="lazy" decoding="async" src="${esc(p.imgs[0])}" alt="">`
    : esc(p.icon || '🎮');
}

function pmediaCard(p: Product): string {
  const im = (p.imgs || []).filter(Boolean);
  if (im.length < 2) return pmedia(p);
  return (
    `<div class="pmr">${im.map((u) => `<img loading="lazy" decoding="async" src="${esc(u)}" alt="">`).join('')}</div>` +
    `<span class="pmc">${fa(1)}/${fa(im.length)}</span>`
  );
}

function tagHtml(p: Product): string {
  return p.tag ? `<span class="tg">${esc(p.tag)}</span>` : '';
}

function heartBtn(id: string, big = false): string {
  const w = getWish().indexOf(id) >= 0;
  return `<button class="hrt${big ? ' big' : ''}${w ? ' on' : ''}" data-act="wish" data-id="${esc(id)}" aria-label="علاقه‌مندی">${ic('heart', w)}${big ? ' علاقه‌مندی' : ''}</button>`;
}

function cmpBtn(id: string, big = false): string {
  const c = getCmp().indexOf(id) >= 0;
  return `<button class="cmp${big ? ' big' : ''}${c ? ' on' : ''}" data-act="cmp" data-id="${esc(id)}" aria-label="مقایسه">${ic('cmp', c)}${big ? ' مقایسه' : ''}</button>`;
}

function rvTag(p: Product): string {
  return p.reviewCount && p.ratingAvg ? ` · ⭐ ${fa(Math.round(p.ratingAvg * 10) / 10)}` : '';
}

function miniCard(p: Product): string {
  const cp = activeProductPrice(p);
  const old = shownOldProductPrice(p);
  return `<div class="mc" data-act="pd" data-id="${esc(p.id)}"><div class="mm">${pmedia(p)}${
    old > cp ? `<span class="bd o">${fa(Math.round((1 - cp / old) * 100))}٪</span>` : ''
  }</div><b>${esc(p.name)}</b><span class="pr">${money(cp)}</span></div>`;
}

function rowHtml(t: string, l: Product[]): string {
  return l.length ? `<h2>${t}</h2><div class="hrow">${l.map(miniCard).join('')}</div>` : '';
}

function miniHtml(list: Product[]): string {
  return list
    .map(
      (p) =>
        `<div class="mini" data-act="pd" data-id="${esc(p.id)}"><div class="mm">${pmedia(p)}</div><b>${esc(p.name)}</b><span>${money(activeProductPrice(p))}</span></div>`
    )
    .join('');
}

function renderFlt(): void {
  const el = $('#flt');
  if (!el) return;
  el.innerHTML =
    `<button class="chip${FL.stock ? ' on' : ''}" data-act="flt" data-k="stock">فقط موجود</button>` +
    `<button class="chip${FL.deal ? ' on' : ''}" data-act="flt" data-k="deal">تخفیف‌دار</button>` +
    `<select id="pf" class="chip"><option value="">همه قیمت‌ها</option>${PF.map(
      (x, i) => `<option value="${i}"${String(FL.pf) === String(i) ? ' selected' : ''}>${x[0]}</option>`
    ).join('')}</select>`;
}

function renderRows(): void {
  const ps = productsList.filter((p) => !p.hidden && p.stock > 0);
  const best = $('#best');
  const deals = $('#deals');
  if (best) best.innerHTML = rowHtml('پرفروش‌ها', ps.filter((p) => p.tag === 'پرفروش'));
  if (deals) deals.innerHTML = rowHtml('تخفیف‌دارها', ps.filter((p) => shownOldProductPrice(p) > activeProductPrice(p)));
}

function renderRecent(): void {
  const ps = getRecent().map(findProduct).filter((x): x is Product => Boolean(x) && !x!.hidden);
  const el = $('#recent');
  if (el) el.innerHTML = ps.length ? `<h2>اخیراً دیده‌شده</h2><div class="strip">${miniHtml(ps)}</div>` : '';
}

function updBadge(): void {
  let n = 0;
  getCart().forEach((l) => {
    n += l.q;
  });
  const c = $('#cn');
  if (c) {
    const old = c.textContent;
    c.textContent = n ? fa(n) : '';
    if (n && c.textContent !== old) {
      c.classList.remove('bump');
      void c.offsetWidth;
      c.classList.add('bump');
    }
  }
  const w = getWish().length;
  const wn = $('#wn');
  if (wn) wn.textContent = w ? fa(w) : '';
}

function updCbar(): void {
  const n = getCmp().length;
  const cb = $('#cbar');
  const cn2 = $('#cn2');
  if (cb) cb.hidden = n < 1;
  if (cn2) cn2.textContent = fa(n);
}

function syncBtns(): void {
  const w = getWish();
  const c = getCmp();
  document.querySelectorAll<HTMLElement>('[data-act=wish]').forEach((b) => {
    const on = w.indexOf(b.dataset.id || '') >= 0;
    const big = b.classList.contains('big');
    b.classList.toggle('on', on);
    b.innerHTML = ic('heart', on) + (big ? ' علاقه‌مندی' : '');
  });
  document.querySelectorAll<HTMLElement>('[data-act=cmp]').forEach((b) => {
    const on = c.indexOf(b.dataset.id || '') >= 0;
    const big = b.classList.contains('big');
    b.classList.toggle('on', on);
    b.innerHTML = ic('cmp', on) + (big ? ' مقایسه' : '');
  });
  updBadge();
  updCbar();
}

function renderGrid(anim = false): void {
  const qEl = $<HTMLInputElement>('#q');
  const sEl = $<HTMLSelectElement>('#sort');
  const q = norm(qEl ? qEl.value.trim() : '');
  const so = sEl ? sEl.value : 'new';
  const low = storeSettings.low;
  const qw = q ? q.split(/\s+/) : [];

  let list = productsList.filter((p) => {
    if (p.hidden) return false;
    if (!(cat === 'همه' || p.cat === cat)) return false;
    if (FL.stock && p.stock <= 0) return false;
    if (FL.deal && !(shownOldProductPrice(p) > activeProductPrice(p))) return false;
    if (FL.pf !== '') {
      const r = PF[Number(FL.pf)];
      const c = activeProductPrice(p);
      if (r && (c < r[1] || c >= r[2])) return false;
    }
    if (!qw.length) return true;
    const h = norm(`${p.name} ${p.cat || ''} ${p.desc || ''} ${p.tag || ''}`);
    return qw.every((w) => h.indexOf(w) >= 0);
  });

  if (so === 'cheap') list.sort((a, b) => activeProductPrice(a) - activeProductPrice(b));
  else if (so === 'exp') list.sort((a, b) => activeProductPrice(b) - activeProductPrice(a));
  else list.sort((a, b) => b.createdAtMs - a.createdAtMs);

  const key = `${q}|${cat}|${so}|${FL.stock}${FL.deal}${FL.pf}`;
  if (key !== lastKey) {
    lastKey = key;
    shown = 12;
  }
  const total = list.length;
  list = list.slice(0, shown);
  let ci = 0;

  const grid = $('#grid');
  if (!grid) return;
  grid.innerHTML =
    (list.length
      ? list
          .map((p) => {
            const bd =
              p.stock <= 0
                ? '<span class="bd">ناموجود</span>'
                : p.stock <= low
                ? `<span class="bd w">فقط ${fa(p.stock)} عدد</span>`
                : '';
            const old = shownOldProductPrice(p);
            const cp = activeProductPrice(p);
            const off = old > cp ? `<span class="bd o">${fa(Math.round((1 - cp / old) * 100))}٪ تخفیف</span>` : '';
            const btn = p.vars.length
              ? `<button class="btn s w" data-act="pd" data-id="${esc(p.id)}"${p.stock <= 0 ? ' disabled' : ''}>انتخاب مدل</button>`
              : `<button class="btn s w" data-act="add" data-id="${esc(p.id)}"${p.stock <= 0 ? ' disabled' : ''}>افزودن به سبد</button>`;
            return `<div class="pc${anim ? ' in' : ''}" style="--i:${Math.min(ci++, 10)}"><div class="pm" data-act="pd" data-id="${esc(p.id)}">${pmediaCard(p)}${bd}${off}${tagHtml(p)}${heartBtn(p.id)}${cmpBtn(p.id)}</div><div class="pb"><h3 data-act="pd" data-id="${esc(p.id)}">${esc(p.name)}</h3><div class="c">${esc(p.cat || '')}${rvTag(p)}</div><div class="pr">${old > cp ? `<s>${fa(old)}</s>` : ''}${money(cp)}</div>${cdHtml(p)}${btn}</div></div>`;
          })
          .join('')
      : loadingShop
      ? '<div class="sk"></div><div class="sk"></div><div class="sk"></div><div class="sk"></div>'
      : '<div class="empty" style="grid-column:1/-1">محصولی پیدا نشد</div>') +
    (total > shown
      ? `<div style="grid-column:1/-1;text-align:center"><button class="btn s g" data-act="more">نمایش بیشتر (${fa(total - shown)})</button></div>`
      : '');
  tickCountdowns();
}

function renderShop(anim = false): void {
  const cats = ['همه'];
  productsList.forEach((p) => {
    if (!p.hidden && p.cat && cats.indexOf(p.cat) < 0) cats.push(p.cat);
  });
  if (cats.indexOf(cat) < 0) cat = 'همه';
  const chips = $('#chips');
  if (chips) {
    chips.innerHTML = cats
      .map((c) => `<button class="chip${c === cat ? ' on' : ''}" data-act="cat" data-c="${esc(c)}">${esc(c)}</button>`)
      .join('');
  }
  renderFlt();
  renderGrid(anim);
  renderRows();
  renderHero3d();
  renderRecent();
  updBadge();
  updCbar();
}

// ==================== Wishlist & Compare ====================
async function toggleWish(id: string): Promise<void> {
  const w = [...getWish()];
  const i = w.indexOf(id);
  if (i >= 0) {
    w.splice(i, 1);
    toast('از علاقه‌مندی‌ها حذف شد');
  } else {
    w.push(id);
    toast('به علاقه‌مندی‌ها اضافه شد ❤️');
  }
  await saveWish(w);
  syncBtns();
  if (curSheet === 'wish') wishView();
}

function toggleCmp(id: string): void {
  const c = [...getCmp()];
  const i = c.indexOf(id);
  if (i >= 0) c.splice(i, 1);
  else {
    if (c.length >= 3) {
      toast('حداکثر ۳ محصول را می‌توانید مقایسه کنید');
      return;
    }
    c.push(id);
  }
  saveCmp(c);
  syncBtns();
  if (curSheet === 'cmp') cmpView();
}

function wishView(): void {
  const ps = getWish().map(findProduct).filter((x): x is Product => Boolean(x) && !x!.hidden);
  if (!ps.length) {
    sheet(
      '<h3 class="t">❤️ علاقه‌مندی‌ها</h3><div class="empty">هنوز محصولی را نپسندیده‌اید.<br>روی قلب 🤍 کنار هر محصول بزنید.</div>',
      'wish',
      curSheet === 'wish'
    );
    return;
  }
  sheet(
    `<h3 class="t">❤️ علاقه‌مندی‌ها</h3>` +
      ps
        .map(
          (p) =>
            `<div class="it"><div class="ic" data-act="pd" data-id="${esc(p.id)}" style="cursor:pointer">${pmedia(p)}</div><div class="in"><b>${esc(p.name)}</b><span>${money(activeProductPrice(p))}${p.stock <= 0 ? ' · ناموجود' : ''}</span></div>` +
            (p.vars.length
              ? `<button class="btn s" data-act="pd" data-id="${esc(p.id)}"${p.stock <= 0 ? ' disabled' : ''}>انتخاب مدل</button>`
              : `<button class="btn s" data-act="add" data-id="${esc(p.id)}"${p.stock <= 0 ? ' disabled' : ''}>🛒</button>`) +
            `<button class="btn s g" data-act="wish" data-id="${esc(p.id)}">✕</button></div>`
        )
        .join(''),
    'wish',
    curSheet === 'wish'
  );
}

function cmpView(): void {
  const ps = getCmp().map(findProduct).filter((x): x is Product => Boolean(x) && !x!.hidden);
  if (ps.length < 2) {
    sheet('<h3 class="t">⚖️ مقایسه محصولات</h3><div class="empty">حداقل ۲ محصول را با دکمه ⚖️ انتخاب کنید.</div>', 'cmp', curSheet === 'cmp');
    return;
  }
  const rows: [string, (p: Product) => string][] = [
    ['قیمت', (p) => `<b style="color:var(--b)">${money(activeProductPrice(p))}</b>`],
    ['دسته', (p) => esc(p.cat || '-')],
    ['موجودی', (p) => (p.stock > 0 ? `${fa(p.stock)} عدد` : 'ناموجود')],
    ['مدل / رنگ', (p) => (p.vars.length ? esc(p.vars.join('، ')) : '-')],
    ['توضیح', (p) => esc(p.desc || '-')],
  ];
  sheet(
    `<h3 class="t">⚖️ مقایسه محصولات</h3><div class="cmpg" style="grid-template-columns:repeat(${ps.length},1fr)">${ps
      .map(
        (p) =>
          `<div class="cmpc"><div class="pm" style="height:84px;font-size:40px;border-radius:10px;overflow:hidden" data-act="pd" data-id="${esc(p.id)}">${pmedia(p)}</div><h4>${esc(p.name)}</h4>` +
          rows.map((r) => `<div class="cl">${r[0]}</div><div class="cv">${r[1](p)}</div>`).join('') +
          `<div style="height:10px"></div>` +
          (p.vars.length
            ? `<button class="btn s w" data-act="pd" data-id="${esc(p.id)}"${p.stock <= 0 ? ' disabled' : ''}>انتخاب مدل</button>`
            : `<button class="btn s w" data-act="add" data-id="${esc(p.id)}"${p.stock <= 0 ? ' disabled' : ''}>افزودن به سبد</button>`) +
          `<div style="height:6px"></div><button class="btn s g w" data-act="cmp" data-id="${esc(p.id)}">حذف</button></div>`
      )
      .join('')}</div>`,
    'cmp',
    curSheet === 'cmp'
  );
}

// ==================== Product Detail & Reviews ====================
function modelOf(p: Product): string | null {
  const m = p.model || 'auto';
  if (m === 'none') return null;
  if (m !== 'auto') return m;
  const t = `${p.cat || ''} ${p.name}`.toLowerCase();
  if (/پد\s*(ماوس|موس)|mouse\s*pad|mousepad/.test(t)) return null;
  if (/ایرپاد|ایرباد|هندزفری|airpod|earbud|earphone/.test(t)) return 'earbuds';
  if (/هدست|هدفون|headset|headphone/.test(t)) return 'headset';
  if (/ماوس|موس|mouse/.test(t)) return 'mouse';
  if (/کیبورد|صفحه.?کلید|keyboard/.test(t)) return 'keyboard';
  return null;
}

function tintOf(name: string): number | null {
  const n = String(name || '');
  for (let i = 0; i < TINTS.length; i++) if (n.indexOf(TINTS[i][0]) >= 0) return TINTS[i][1];
  return null;
}

function stars(n: number): string {
  const r = Math.max(0, Math.min(5, Math.round(n)));
  return '★★★★★'.slice(0, r) + '☆☆☆☆☆'.slice(0, 5 - r);
}

function specsHtml(p: Product): string {
  const rows = String(p.specs || '')
    .split('\n')
    .map((l) => {
      const m = l.match(/^\s*([^:：|]+)[:：|]\s*(.+)$/);
      return m ? [m[1].trim(), m[2].trim()] : null;
    })
    .filter((x): x is [string, string] => Boolean(x));
  return rows.length
    ? `<h3 class="t" style="font-size:15px;margin-top:14px">مشخصات</h3><table class="spec">${rows
        .map((r) => `<tr><td>${esc(r[0])}</td><td>${esc(r[1])}</td></tr>`)
        .join('')}</table>`
    : '';
}

function shipHtml(): string {
  const t = String(storeSettings.shipInfo || '').trim();
  return t
    ? `<details class="ship"><summary>🚚 ارسال، ضمانت و مرجوعی</summary><div class="hint" style="white-space:pre-line;margin-top:6px">${esc(t)}</div></details>`
    : '';
}

function reviewsHtml(): string {
  const a = activeDetailReviews;
  const avg = a.length ? a.reduce((sum, x) => sum + x.r, 0) / a.length : 0;
  let h =
    `<h3 class="t" style="font-size:15px;margin-top:20px">⭐ نظرات مشتریان` +
    (a.length
      ? ` <span style="color:#f5b301">${fa(Math.round(avg * 10) / 10)}</span> <span class="hint" style="display:inline">(${fa(a.length)} نظر)</span>`
      : '') +
    '</h3>';
  h += a.length
    ? a
        .map((x) => {
          const canDel = authState.isAdmin || (authState.user && authState.user.uid === x.uid);
          return `<div class="hint" style="border:1px solid var(--line);border-radius:12px;padding:8px 12px;margin-bottom:8px"><b>${esc(x.n || 'مشتری')}</b> <span style="color:#f5b301">${stars(x.r)}</span>${
            canDel ? ` <button class="chip" data-act="rvdel" data-rid="${esc(x.id)}">🗑</button>` : ''
          }<div style="white-space:pre-line;margin-top:4px">${esc(x.t || '')}</div></div>`;
        })
        .join('')
    : '<div class="hint">هنوز نظری ثبت نشده است.</div>';

  h +=
    `<div style="margin:8px 0 10px;border:1px solid var(--line);border-radius:12px;padding:10px">` +
    `<div class="row"><input id="rvn" placeholder="نام شما" value="${esc(userProfile?.name || authState.user?.displayName || '')}"><select id="rvr" style="max-width:130px"><option value="5">⭐⭐⭐⭐⭐ (۵)</option><option value="4">⭐⭐⭐⭐ (۴)</option><option value="3">⭐⭐⭐ (۳)</option><option value="2">⭐⭐ (۲)</option><option value="1">⭐ (۱)</option></select></div>` +
    `<textarea id="rvt" placeholder="نظر خود را بنویسید..." style="margin-top:8px"></textarea>` +
    `<button class="btn s g w" data-act="rvsubmit" style="margin-top:8px">✍️ ثبت نظر ابری</button>` +
    `</div>`;
  return h;
}

function detailView(id: string): void {
  const p = findProduct(id);
  if (!p) return;
  sel.id = p.id;
  sel.i = 0;
  sel.v = p.vars[0] || '';
  sel.td = false;
  sel.vid = false;
  activeDetailReviews = [];

  if (unsubReviews) unsubReviews();
  unsubReviews = subscribeProductReviews(p.id, (revs) => {
    activeDetailReviews = revs;
    if (curSheet === 'detail' && sel.id === p.id) {
      const box = document.getElementById('rvbox');
      if (box) box.innerHTML = reviewsHtml();
    }
  });

  pushRecent(p.id);
  renderRecent();
  try {
    history.replaceState(null, '', `#p-${p.id}`);
  } catch {
    // ignore
  }
  renderDetail(false);
}

function renderDetail(keep = false): void {
  const p = findProduct(sel.id);
  if (!p) return;
  const im = p.imgs || [];
  const mdl = modelOf(p);
  const use3 = !!(sel.td && mdl);
  const hasV = !!p.video;
  const showV = hasV && !!sel.vid && !use3;
  const main = use3
    ? '<canvas id="v3c"></canvas><div class="v3h">با انگشت بکشید و بچرخانید</div>'
    : showV
    ? `<video controls playsinline preload="metadata" poster="${esc(im[0] || '')}" src="${esc(p.video)}"></video>`
    : im.length
    ? `<img data-act="zoom" src="${esc(im[sel.i] || im[0])}" alt="">`
    : esc(p.icon || '🎮');

  const th =
    !use3 && (im.length > 1 || hasV)
      ? `<div class="th">${im
          .map(
            (u, i) =>
              `<button class="${!showV && i === sel.i ? 'on' : ''}" data-act="dimg" data-i="${i}"><img src="${esc(u)}" alt=""></button>`
          )
          .join('')}${
          hasV ? `<button class="${showV ? 'on' : ''}" data-act="dvid" style="font-size:24px;display:grid;place-items:center">🎬</button>` : ''
        }</div>`
      : '';

  const mt = mdl
    ? `<div class="tabs" style="margin:0 0 8px"><button class="tab${use3 ? '' : ' on'}" data-act="v3off">🖼 تصویر</button><button class="tab${use3 ? ' on' : ''}" data-act="v3on">🧊 سه‌بعدی</button></div>`
    : '';
  const vr = p.vars.length
    ? `<label>انتخاب مدل / رنگ</label><div class="chips">${p.vars
        .map((v) => `<button class="chip${v === sel.v ? ' on' : ''}" data-act="dvar" data-v="${esc(v)}">${esc(v)}</button>`)
        .join('')}</div>`
    : '';

  const old = shownOldProductPrice(p);
  const cp = activeProductPrice(p);
  let rel = productsList.filter((x) => !x.hidden && x.id !== p.id && x.cat && x.cat === p.cat);
  if (rel.length < 4) {
    productsList.forEach((x) => {
      if (!x.hidden && x.id !== p.id && rel.indexOf(x) < 0 && rel.length < 6) rel.push(x);
    });
  }
  rel = rel.slice(0, 6);

  sheet(
    `<div style="height:20px"></div>${mt}<div class="gal">${main}${tagHtml(p)}</div>${th}` +
      `<h3 class="t" style="margin-bottom:4px">${esc(p.name)}</h3><div class="hint">${esc(p.cat || '')}</div>` +
      `<div class="big">${old > cp ? `<s>${fa(old)}</s>` : ''}${money(cp)}</div>${cdHtml(p, true)}` +
      `<p class="hint" style="white-space:pre-line">${esc(p.desc || '')}</p>${specsHtml(p)}${vr}` +
      `<div class="hint">${p.stock <= 0 ? 'ناموجود' : `موجودی: ${fa(p.stock)} عدد`}</div><div style="height:10px"></div>` +
      `<div class="row" style="margin-bottom:10px">${heartBtn(p.id, true)}${cmpBtn(p.id, true)}</div>` +
      `<button class="btn s g w" data-act="pshare" style="margin-bottom:10px">🔗 اشتراک‌گذاری لینک محصول</button>` +
      `<button class="btn w" data-act="dadd"${p.stock <= 0 ? ' disabled' : ''}>افزودن به سبد</button>` +
      `<button class="btn s g w" data-act="qbuy" style="margin-top:8px"${p.stock <= 0 ? ' disabled' : ''}>⚡ خرید سریع و ثبت سفارش</button>` +
      `${shipHtml()}<div id="rvbox">${reviewsHtml()}</div>` +
      (rel.length ? `<h3 class="t" style="font-size:15px;margin-top:20px">محصولات مشابه</h3><div class="strip">${miniHtml(rel)}</div>` : ''),
    'detail',
    keep
  );

  tickCountdowns();
  if (use3 && mdl) {
    const thColors = THEMES[storeSettings.theme] || THEMES.purple;
    if (!startViewer(mdl, tintOf(sel.v), [thColors[0], thColors[1]])) {
      sel.td = false;
      toast('مرورگر شما نمایش سه‌بعدی را پشتیبانی نمی‌کند');
      renderDetail(true);
    }
  }
}

// ==================== Cart & Transactional Checkout ====================
async function addCart(id: string, v: string): Promise<boolean> {
  const p = findProduct(id);
  if (!p) return false;
  const c = getCart().map((x) => ({ ...x }));
  let tot = 0;
  let line: CartItem | null = null;
  c.forEach((l) => {
    if (l.id === p.id) {
      tot += l.q;
      if (l.v === v) line = l;
    }
  });
  if (tot + 1 > p.stock) {
    toast('موجودی کافی نیست');
    return false;
  }
  if (line) (line as CartItem).q++;
  else c.push({ id: p.id, v, q: 1 });
  await saveCart(c);
  updBadge();
  toast('به سبد اضافه شد ✓');
  return true;
}

async function changeQty(id: string, v: string, d: number): Promise<void> {
  let c = getCart().map((x) => ({ ...x }));
  const p = findProduct(id);
  let line: CartItem | null = null;
  let tot = 0;
  c.forEach((l) => {
    if (l.id === id) {
      tot += l.q;
      if (l.v === v) line = l;
    }
  });
  if (!line) return;
  if (d > 0 && p && tot + d > p.stock) {
    toast('موجودی کافی نیست');
    return;
  }
  (line as CartItem).q += d;
  if ((line as CartItem).q <= 0) c = c.filter((l) => l !== line);
  await saveCart(c);
  updBadge();
  cartView();
}

function cartLines() {
  const L: { p: Product; v: string; q: number }[] = [];
  getCart().forEach((l) => {
    const p = findProduct(l.id);
    if (p && !p.hidden && l.q > 0) L.push({ p, v: l.v, q: l.q });
  });
  return L;
}

function calcCart(L: { p: Product; v: string; q: number }[]) {
  let sub = 0;
  const s = storeSettings;
  L.forEach((l) => {
    sub += activeProductPrice(l.p) * l.q;
  });
  let disc = 0;
  if (appliedCoupon && appliedCoupon.on) {
    disc =
      appliedCoupon.type === 'percent'
        ? Math.round((sub * Math.min(appliedCoupon.val, 100)) / 100)
        : Math.min(appliedCoupon.val, sub);
  }
  const after = sub - disc;
  const ship = s.ship > 0 && !(s.freeOver > 0 && after >= s.freeOver) ? s.ship : 0;
  return { sub, disc, ship, total: after + ship };
}

function cartView(): void {
  const L = cartLines();
  const keep = curSheet === 'cart';
  if (!L.length) {
    sheet('<h3 class="t">🛒 سبد خرید</h3><div class="empty">سبد خرید خالی است</div>', 'cart');
    return;
  }
  const s = storeSettings;
  const k = calcCart(L);
  if (!draft.on) draft.on = userProfile?.name || authState.user?.displayName || '';
  if (!draft.op) draft.op = userProfile?.phone || e164ToLocalIranPhone(authState.user?.phoneNumber) || '';
  if (!draft.oa) draft.oa = userProfile?.addr || '';

  const pays = `<option value="tg">هماهنگی پرداخت در پیام‌رسان</option>${
    s.card ? '<option value="card">کارت به کارت</option>' : ''
  }`;

  const authNotice = !authState.user
    ? `<div class="oc warn"><b>🔐 ورود پیش از ثبت نهایی سفارش</b><p class="hint" style="margin:4px 0 8px">برای ثبت سفارش و پیگیری لحظه‌ای در همه دستگاه‌ها، پس از زدن دکمه ثبت، ورود پیامکی یا گوگل انجام می‌شود.</p></div>`
    : '';

  sheet(
    `<h3 class="t">🛒 سبد خرید</h3>` +
      L.map(
        (i) =>
          `<div class="it"><div class="ic">${pmedia(i.p)}</div><div class="in"><b>${esc(i.p.name)}${
            i.v ? ` <span>(${esc(i.v)})</span>` : ''
          }</b><span>${money(activeProductPrice(i.p))}</span></div><div class="q"><button data-act="qty" data-id="${esc(i.p.id)}" data-v="${esc(i.v)}" data-d="1">+</button><b>${fa(i.q)}</b><button data-act="qty" data-id="${esc(i.p.id)}" data-v="${esc(i.v)}" data-d="-1">−</button></div></div>`
      ).join('') +
      `<div class="row" style="margin-top:10px"><input id="cc" placeholder="کد تخفیف" value="${esc(draft.cc || appliedCoupon?.code || '')}"><button class="btn s g" data-act="code" style="flex:none">اعمال</button></div>` +
      `<div style="height:8px"></div><div class="sum"><span>جمع محصولات</span><span>${money(k.sub)}</span></div>` +
      (k.disc ? `<div class="sum" style="color:var(--ok)"><span>تخفیف (${esc(appliedCoupon?.code || '')})</span><span>−${money(k.disc)}</span></div>` : '') +
      (s.ship > 0 ? `<div class="sum"><span>هزینه ارسال</span><span>${k.ship ? money(k.ship) : 'رایگان'}</span></div>` : '') +
      (s.ship > 0 && s.freeOver > 0 && k.ship > 0
        ? `<div class="hint" style="color:var(--warn);margin:4px 0">🚚 با ${money(s.freeOver - (k.sub - k.disc))} خرید بیشتر، ارسال رایگان می‌شود</div>`
        : '') +
      `<div class="tot"><span>مبلغ نهایی</span><span style="color:var(--b)">${money(k.total)}</span></div>` +
      authNotice +
      `<h3 class="t" style="font-size:15px;margin-top:6px">اطلاعات تحویل</h3>` +
      `<label>نام و نام خانوادگی</label><input id="on" value="${esc(draft.on)}">` +
      `<label>شماره موبایل</label><input id="op" inputmode="tel" placeholder="09123456789" value="${esc(draft.op)}">` +
      `<label>آدرس کامل</label><textarea id="oa">${esc(draft.oa)}</textarea>` +
      `<label>توضیحات (اختیاری)</label><input id="oo" value="${esc(draft.oo)}">` +
      `<label>روش پرداخت</label><select id="opay">${pays}</select>` +
      `<div style="height:12px"></div><button class="btn w" id="orderBtn" data-act="order">ثبت سفارش</button>`,
    'cart',
    keep
  );

  const payEl = document.getElementById('opay') as HTMLSelectElement | null;
  if (draft.pay && payEl) payEl.value = draft.pay;
}

async function applyCode(): Promise<void> {
  const c = val('cc');
  if (!c) {
    appliedCoupon = null;
    draft.cc = '';
    cartView();
    return;
  }
  if (!authState.user) {
    toast('برای بررسی کد تخفیف ابتدا وارد حساب کاربری شوید');
    guestAuthReturnToCart = true;
    accountView();
    return;
  }
  try {
    const cd = await validateCouponCode(c);
    if (!cd) {
      appliedCoupon = null;
      toast('کد تخفیف معتبر نیست');
    } else {
      appliedCoupon = cd;
      draft.cc = cd.code;
      toast('کد تخفیف اعمال شد ✓');
    }
    cartView();
  } catch {
    toast('خطا در بررسی کد تخفیف');
  }
}

async function placeOrder(): Promise<void> {
  const name = val('on');
  const phone = en(val('op'));
  const addr = val('oa');
  const note = val('oo');
  const pay = (val('opay') as 'tg' | 'card') || 'tg';

  draft = { ...draft, on: name, op: phone, oa: addr, oo: note, pay };

  if (name.length < 3) {
    toast('نام را وارد کنید');
    return;
  }
  if (!/^09\d{9}$/.test(phone)) {
    toast('شماره موبایل معتبر نیست (مثال: 09123456789)');
    return;
  }
  if (addr.length < 8) {
    toast('آدرس را کامل وارد کنید');
    return;
  }
  if (!authState.user) {
    toast('لطفاً ابتدا وارد حساب کاربری شوید');
    guestAuthReturnToCart = true;
    accountView();
    return;
  }

  const L = cartLines();
  if (!L.length) {
    toast('سبد خرید خالی است');
    return;
  }

  const btn = document.getElementById('orderBtn') as HTMLButtonElement | null;
  if (btn) {
    btn.disabled = true;
    btn.textContent = 'در حال ثبت سفارش...';
  }

  if (!pendingCheckoutOrderId) {
    pendingCheckoutOrderId = `ord_${authState.user.uid.slice(0, 8)}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  }

  try {
    const order = await createOrderTransaction({
      orderId: pendingCheckoutOrderId,
      customerName: name,
      phone,
      address: addr,
      note,
      paymentMethod: pay,
      couponCode: appliedCoupon ? appliedCoupon.code : '',
      cart: getCart(),
      settings: storeSettings,
    });

    pendingCheckoutOrderId = '';
    draft = { on: '', op: '', oa: '', oo: '', cc: '', pay: '' };
    appliedCoupon = null;
    if (userProfile) userProfile = { ...userProfile, cart: [] };
    updBadge();

    const s = storeSettings;
    sheet(
      `<h3 class="t">✅ سفارش ثبت شد</h3><div class="oc"><div class="h"><b>کد پیگیری: ${esc(order.code)}</b></div>مبلغ نهایی: ${money(order.finalAmount)}</div>` +
        (pay === 'card' && s.card
          ? `<div class="oc"><b>کارت به کارت</b><div style="font-size:18px;letter-spacing:1px;margin:8px 0;direction:ltr;text-align:center">${esc(s.card)}</div><div class="hint" style="text-align:center">به نام ${esc(s.cardOwner || '-')}</div><div style="height:8px"></div><button class="btn s g w" data-act="copycard">کپی شماره کارت</button></div>`
          : '') +
        `<p class="hint">سفارش شما با موفقیت در سیستم ابری ثبت شد. برای هماهنگی ارسال می‌توانید متن سفارش را در تلگرام یا روبیکا نیز ارسال کنید.</p>` +
        `<button class="btn w k" data-act="tg" data-id="${esc(order.id)}">ارسال سفارش در تلگرام</button>` +
        (s.rb ? `<div style="height:8px"></div><button class="btn w k" data-act="rb" data-id="${esc(order.id)}">ارسال سفارش در روبیکا</button>` : ''),
      'done'
    );
  } catch (err) {
    toast(err instanceof Error ? err.message : 'خطا در ثبت سفارش');
    if (btn) {
      btn.disabled = false;
      btn.textContent = 'ثبت سفارش';
    }
  }
}

function orderText(o: Order): string {
  return (
    `سفارش جدید ${storeSettings.name}\nکد: ${o.code}\nنام: ${o.customerName}\nموبایل: ${o.phone}\nآدرس: ${o.address}` +
    (o.note ? `\nتوضیحات: ${o.note}` : '') +
    `\n---\n` +
    o.items.map((i) => `${i.qty}× ${i.name}${i.v ? ` (${i.v})` : ''} — ${money(i.price)}`).join('\n') +
    `\n---\n` +
    (o.discount ? `تخفیف (${o.couponCode}): ${money(o.discount)}\n` : '') +
    (o.shippingFee ? `ارسال: ${money(o.shippingFee)}\n` : '') +
    `مبلغ نهایی: ${money(o.finalAmount)}\nپرداخت: ${o.paymentMethod === 'card' ? 'کارت به کارت' : 'هماهنگی در پیام‌رسان'}`
  );
}

function findOrderAny(id: string): Order | undefined {
  return adminOrders.find((x) => x.id === id) || myOrders.find((x) => x.id === id);
}

function sendTg(id: string): void {
  const o = findOrderAny(id);
  if (!o) return;
  const t = orderText(o);
  copyText(t);
  openExternalTab(`https://t.me/${storeSettings.tg}?text=${encodeURIComponent(t)}`);
}

function sendRb(id: string): void {
  const o = findOrderAny(id);
  if (!o) return;
  copyText(orderText(o));
  toast('متن سفارش کپی شد؛ در روبیکا Paste کنید');
  openExternalTab(`https://rubika.ir/${storeSettings.rb}`);
}

// ==================== Customer Account & Auth ====================
function itemTxt(i: { name: string; v?: string; qty: number }): string {
  return `${esc(i.name)}${i.v ? ` (${esc(i.v)})` : ''} × ${fa(i.qty)}`;
}

function accountView(): void {
  const u = authState.user;
  if (u) {
    const dispName = userProfile?.name || u.displayName || 'کاربر پیکسرشاپ';
    const dispPhone = userProfile?.phone || e164ToLocalIranPhone(u.phoneNumber);
    const dispEmail = userProfile?.email || u.email || '';

    const notifsHtml = notificationsList.length
      ? notificationsList
          .slice(0, 8)
          .map((n) => {
            const canMarkRead = !n.read && n.targetUid === u.uid;
            return `<div class="oc" style="border-color:${n.read ? 'var(--line)' : 'var(--a)'}${
              canMarkRead ? ';cursor:pointer' : ''
            }"${canMarkRead ? ` data-act="notifread" data-id="${esc(n.id)}"` : ''}><div class="h"><b>🔔 ${esc(
              n.title
            )}</b><span class="hint">${new Date(n.createdAtMs).toLocaleDateString('fa-IR')}</span></div><div class="hint">${esc(
              n.message
            )}</div>${canMarkRead ? '<div class="hint" style="color:var(--b);font-size:11px;margin-top:4px">برای علامت‌گذاری به‌عنوان خوانده‌شده لمس کنید</div>' : ''}</div>`;
          })
          .join('')
      : '<div class="hint">اعلان جدیدی وجود ندارد.</div>';

    const ordersHtml = myOrders.length
      ? myOrders
          .map(
            (o) =>
              `<div class="oc"><div class="h"><b>${esc(o.code)}</b><span class="st ${o.status}">${STATUS_LABELS[o.status]}</span></div>${o.items
                .map(itemTxt)
                .join('، ')}<div style="margin-top:6px;color:var(--b)">${money(o.finalAmount)}</div><div class="hint">${esc(o.dateFa)}</div></div>`
          )
          .join('')
      : '<div class="empty">هنوز سفارشی ندارید</div>';

    sheet(
      `<h3 class="t">👤 ${esc(dispName)}</h3>` +
        `<div class="hint">${dispPhone ? `موبایل: ${esc(dispPhone)} ` : ''}${dispEmail ? `· ${esc(dispEmail)}` : ''}</div>` +
        `<div class="hint" style="direction:ltr;text-align:right;font-size:11px;margin-top:4px">UID: ${esc(u.uid)}</div>` +
        (authState.isAdmin
          ? `<button class="btn w k" data-act="openadmin" style="margin:12px 0">⚙️ ورود به پنل مدیریت</button>`
          : '') +
        `<label>نام و نام خانوادگی</label><input id="unm" value="${esc(userProfile?.name || u.displayName || '')}">` +
        `<label>شماره موبایل</label><input id="uph" inputmode="tel" placeholder="09123456789" value="${esc(dispPhone)}">` +
        `<label>آدرس ذخیره‌شده</label><textarea id="ua">${esc(userProfile?.addr || '')}</textarea>` +
        `<div style="height:8px"></div><button class="btn s g" data-act="saveaddr">ذخیره اطلاعات پروفایل</button>` +
        `<h3 class="t" style="font-size:15px;margin-top:18px">🔔 اعلان‌ها</h3>${notifsHtml}` +
        `<h3 class="t" style="font-size:15px;margin-top:18px">سفارش‌های من</h3>${ordersHtml}` +
        `<button class="btn g w" data-act="logout" style="margin-top:8px">خروج از حساب</button>`,
      'account',
      curSheet === 'account'
    );
    return;
  }

  const legacy = inspectLegacyLocalStorage();
  const legacyNotice = legacy.hasLegacyUsers
    ? `<div class="oc warn"><b>🔄 اطلاعیه امنیت حساب‌های قبلی</b><div class="hint">برای محافظت از اطلاعات شما، رمزهای عبور نسخه قبلی به سرور منتقل نشده‌اند. لطفاً برای همگام‌سازی سفارش‌ها و سبد خرید بین دستگاه‌ها، با شماره موبایل (کد پیامکی) یا حساب گوگل وارد شوید.</div></div>`
    : '';

  const phoneBody = !phoneOtpSentTo
    ? `<label>شماره موبایل</label><input id="ap" inputmode="tel" placeholder="09123456789" value="${esc(draft.op)}">` +
      `<div id="ps-recaptcha"></div><div style="height:12px"></div>` +
      `<button class="btn w" id="sendOtpBtn" data-act="sendotp">ارسال کد تأیید پیامکی</button>`
    : `<div class="hint">کد تأیید به شماره <b style="direction:ltr;display:inline-block">${esc(phoneOtpSentTo)}</b> ارسال شد.</div>` +
      `<label>کد تأیید ۶ رقمی</label><input id="otp" inputmode="numeric" placeholder="123456">` +
      `<div style="height:12px"></div><button class="btn w" id="verifyOtpBtn" data-act="verifyotp">تأیید و ورود</button>` +
      `<button class="btn s g w" data-act="resetotp" style="margin-top:8px">تغییر شماره موبایل</button>`;

  const googleBody =
    `<p class="hint">ورود سریع و امن یک‌کلیکی با حساب گوگل (بدون نیاز به رمز عبور جداگانه):</p>` +
    `<button class="btn w" data-act="glogin">🔐 ورود با حساب گوگل</button>`;

  sheet(
    `<h3 class="t">ورود / ثبت‌نام امن</h3>${legacyNotice}` +
      `<div class="tabs"><button class="tab${authLoginTab === 'phone' ? ' on' : ''}" data-act="atab" data-t="phone">📱 شماره موبایل (پیامک)</button><button class="tab${authLoginTab === 'google' ? ' on' : ''}" data-act="atab" data-t="google">🌐 حساب گوگل</button></div>` +
      (authLoginTab === 'phone' ? phoneBody : googleBody),
    'account'
  );
}

// ==================== Admin Panel ====================
function adminLoginPrompt(): void {
  const u = authState.user;
  if (!u) {
    sheet(
      `<h3 class="t">⚙️ ورود امن مدیر</h3>` +
        `<p class="hint">دسترسی مدیریت از طریق احراز هویت Firebase و نقش‌های امن (Custom Claims / مدیران مجاز) کنترل می‌شود.</p>` +
        `<button class="btn w" data-act="glogin_admin">🔐 ورود با حساب گوگل مدیر</button>` +
        `<div style="height:8px"></div><button class="btn g w" data-act="account">ورود با شماره موبایل</button>`,
      'adminlogin'
    );
    return;
  }

  sheet(
    `<h3 class="t">⛔ دسترسی مدیریت محدود است</h3>` +
      `<p class="hint">حساب فعلی شما (${esc(u.email || u.phoneNumber || u.uid)}) دسترسی مدیریت ندارد. اگر مدیر جدید هستید، مدیر اصلی باید شناسه زیر را در بخش «مدیران» یا اسکریپت Custom Claims ثبت کند:</p>` +
      `<div class="oc" style="direction:ltr;text-align:left;word-break:break-all"><b>UID:</b> ${esc(u.uid)}<br><b>Email:</b> ${esc(u.email || '-')}</div>` +
      `<button class="btn g w" data-act="copyuid" data-uid="${esc(u.uid)}">کپی UID</button>`,
    'adminlogin'
  );
}

function cmpN(v: number): string {
  return v >= 1e6 ? `${fa(+(v / 1e6).toFixed(1))}م` : v >= 1e3 ? `${fa(Math.round(v / 1e3))}ه` : v > 0 ? fa(v) : '';
}

function lowList(): Product[] {
  const lo = storeSettings.low;
  return productsList.filter((p) => p.stock <= lo);
}

function statsHtml(): string {
  const all = adminOrders;
  const ok = all.filter((o) => o.status !== 'canceled');
  let rev = 0;
  const cnt: Record<string, number> = {};
  ok.forEach((o) => {
    rev += o.finalAmount;
  });
  all.forEach((o) => {
    cnt[o.status] = (cnt[o.status] || 0) + 1;
  });

  const t0 = new Date();
  t0.setHours(0, 0, 0, 0);
  let today = 0;
  ok.forEach((o) => {
    if (o.ts >= t0.getTime()) today += o.finalAmount;
  });

  const days: { l: string; v: number }[] = [];
  let max = 1;
  for (let i = stp - 1; i >= 0; i--) {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - i);
    const s0 = d.getTime();
    const e0 = s0 + 864e5;
    let sum = 0;
    ok.forEach((o) => {
      if (o.ts >= s0 && o.ts < e0) sum += o.finalAmount;
    });
    days.push({
      l: stp > 7 && i % 5 !== 0 ? '' : d.toLocaleDateString('fa-IR', { month: 'numeric', day: 'numeric' }),
      v: sum,
    });
    if (sum > max) max = sum;
  }

  const tp: Record<string, number> = {};
  const cr: Record<string, number> = {};
  ok.forEach((o) => {
    o.items.forEach((it) => {
      tp[it.name] = (tp[it.name] || 0) + it.qty;
      const p = findProduct(it.id);
      const c = (p && p.cat) || 'نامشخص';
      cr[c] = (cr[c] || 0) + it.price * it.qty;
    });
  });

  const top = Object.keys(tp).sort((a, b) => tp[b] - tp[a]).slice(0, 5);
  const cats = Object.keys(cr).sort((a, b) => cr[b] - cr[a]);
  const cmax = cats.length ? cr[cats[0]] : 1;
  const low = lowList();
  const tot = all.length || 1;

  return (
    (cnt.new
      ? `<div class="oc" style="border-color:var(--a)"><b>🔔 ${fa(cnt.new)} سفارش جدید در انتظار بررسی</b><div style="height:8px"></div><button class="btn s" data-act="goneworders">مشاهده سفارش‌ها</button></div>`
      : '') +
    (low.length
      ? `<div class="oc warn"><b>⚠️ هشدار موجودی (${fa(low.length)} محصول)</b>${low
          .map(
            (p) =>
              `<div class="sum"><span>${esc(p.name)}</span><span style="color:${p.stock ? 'var(--warn)' : 'var(--bad)'}">${
                p.stock ? `${fa(p.stock)} عدد` : 'تمام شده'
              }</span></div>`
          )
          .join('')}</div>`
      : '') +
    `<div class="kpi"><div><b>${money(rev)}</b><span>مجموع فروش</span></div><div><b>${money(today)}</b><span>فروش امروز</span></div><div><b>${fa(ok.length)}</b><span>سفارش فعال</span></div><div><b>${money(ok.length ? Math.round(rev / ok.length) : 0)}</b><span>میانگین هر سفارش</span></div></div>` +
    `<div class="oc"><div class="row" style="margin-bottom:10px"><b>نمودار فروش</b><div class="chips" style="justify-content:flex-end;padding:0"><button class="chip${stp === 7 ? ' on' : ''}" data-act="stp" data-n="7">۷ روز</button><button class="chip${stp === 30 ? ' on' : ''}" data-act="stp" data-n="30">۳۰ روز</button></div></div><div class="bars">${days
      .map(
        (d) =>
          `<div class="bar"><em>${stp <= 7 ? cmpN(d.v) : ''}</em><i style="height:${Math.round((d.v / max) * 78)}%"></i><span>${d.l}</span></div>`
      )
      .join('')}</div></div>` +
    `<div class="oc"><b>وضعیت سفارش‌ها</b><div style="height:6px"></div>${Object.keys(STATUS_LABELS)
      .map(
        (k) =>
          `<div class="hr"><span>${STATUS_LABELS[k as OrderStatus]}</span><div class="tr"><i style="width:${Math.round(((cnt[k] || 0) / tot) * 100)}%"></i></div><b>${fa(cnt[k] || 0)}</b></div>`
      )
      .join('')}</div>` +
    `<div class="oc"><b>پرفروش‌ها</b>${
      top.length
        ? top.map((n) => `<div class="sum"><span>${esc(n)}</span><span>${fa(tp[n])} عدد</span></div>`).join('')
        : '<div class="hint">هنوز فروشی ثبت نشده</div>'
    }</div>` +
    `<div class="oc"><b>فروش به تفکیک دسته</b><div class="hint">قبل از تخفیف و ارسال</div><div style="height:4px"></div>${
      cats.length
        ? cats
            .map(
              (c) =>
                `<div class="hr"><span>${esc(c)}</span><div class="tr"><i style="width:${Math.round((cr[c] / cmax) * 100)}%"></i></div><b>${cmpN(cr[c])}</b></div>`
            )
            .join('')
        : '<div class="hint">هنوز فروشی ثبت نشده</div>'
    }</div>`
  );
}

function thumbsHtml(): string {
  return tmpImgs
    .map(
      (u, i) =>
        `<span style="position:relative;display:inline-block;margin:4px"><img src="${esc(u)}" style="width:56px;height:56px;border-radius:10px;object-fit:cover"><button data-act="rmimg" data-i="${i}" style="position:absolute;top:-6px;left:-6px;width:20px;height:20px;border-radius:50%;border:0;background:var(--bad);color:#fff;font-size:11px;cursor:pointer">✕</button></span>`
    )
    .join('');
}

function vstatHtml(): string {
  if (vidUploadProgress !== null) {
    return `در حال آپلود ویدیو... ${fa(vidUploadProgress)}٪`;
  }
  return tmpVideo
    ? 'ویدیو در فضای ابری آماده است ✓ <button class="btn s r" data-act="vdel">حذف ویدیو</button>'
    : 'ویدیویی انتخاب نشده';
}

function toLocalInput(ts: number): string {
  if (!ts) return '';
  const d = new Date(ts - new Date(ts).getTimezoneOffset() * 60000);
  return d.toISOString().slice(0, 16);
}

function localDT(ms: number): string {
  return toLocalInput(ms);
}

function bulkHtml(): string {
  const cats: string[] = [];
  productsList.forEach((p) => {
    if (p.cat && cats.indexOf(p.cat) < 0) cats.push(p.cat);
  });
  return `<div style="border:1px solid var(--line);border-radius:14px;padding:10px;margin:12px 0"><h3 class="t" style="font-size:15px">🏷 تخفیف گروهی</h3><div class="row"><select id="bkc"><option value="">همه محصولات</option>${cats
    .map((c) => `<option>${esc(c)}</option>`)
    .join('')}</select><input id="bkp" inputmode="numeric" placeholder="درصد مثلاً ۱۰" style="max-width:120px"></div><div class="row" style="margin-top:6px"><button class="btn s" data-act="bkon">اعمال تخفیف</button><button class="btn s g" data-act="bkoff">حذف تخفیف</button></div></div>`;
}

function orderList(): Order[] {
  return adminOrders.filter(
    (o) =>
      (ofs === 'all' || o.status === ofs) &&
      (!ofq || `${o.code} ${o.phone} ${o.customerName}`.toLowerCase().indexOf(ofq.toLowerCase()) >= 0)
  );
}

function designHtml(): string {
  const s = storeSettings;
  const l = layoutOf(s);
  const m = menuOf(s);
  const cp = s.camp || { text: '', end: 0 };
  let h =
    `<h3 class="t" style="font-size:15px">⏰ کمپین / جشنواره تخفیف</h3><label>متن</label><input id="cpt" value="${esc(cp.text || '')}" placeholder="مثلاً: تخفیف ویژه آخر هفته">` +
    `<label>پایان کمپین</label><input id="cpe" type="datetime-local" value="${cp.end ? localDT(cp.end) : ''}">` +
    `<div class="row" style="margin:6px 0 14px"><button class="btn s" data-act="cpset">ذخیره کمپین</button><button class="btn s g" data-act="cpclr">حذف کمپین</button></div>` +
    `<h3 class="t" style="font-size:15px">🧩 بخش‌های صفحه اصلی</h3><p class="hint">با ▲ ▼ جابه‌جا کن و با 👁 نشان بده یا مخفی کن.</p>`;

  h += l
    .map(
      (x, i) =>
        `<div class="row" style="align-items:center;margin-bottom:6px"><b style="flex:1${x.on ? '' : ';opacity:.45'}">${esc(secName(x.id))}</b><button class="chip" data-act="lyup" data-i="${i}">▲</button><button class="chip" data-act="lydn" data-i="${i}">▼</button><button class="chip" data-act="lytg" data-i="${i}">${x.on ? '👁' : '🚫'}</button>${
          x.id.indexOf('c_') === 0 ? `<button class="chip" data-act="csdel" data-i="${esc(x.id.slice(2))}">🗑</button>` : ''
        }</div>`
    )
    .join('');

  h +=
    `<h3 class="t" style="font-size:15px;margin-top:16px">➕ بخش جدید</h3><label>عنوان</label><input id="cst"><label>متن</label><textarea id="csx"></textarea><label>متن دکمه (اختیاری)</label><input id="csb"><label>لینک دکمه (اختیاری)</label><input id="csl" style="direction:ltr;text-align:left"><button class="btn s w" data-act="csadd" style="margin-top:8px">افزودن بخش</button>` +
    `<h3 class="t" style="font-size:15px;margin-top:18px">☰ منوی بالای سایت</h3>` +
    m
      .map(
        (x, i) =>
          `<div class="row" style="align-items:center;margin-bottom:6px"><span style="flex:1">${esc(x.t)} <span class="hint" style="display:inline;direction:ltr">${esc(x.a)}</span></span><button class="chip" data-act="mndel" data-i="${i}">🗑</button></div>`
      )
      .join('') +
    `<label>عنوان گزینه جدید</label><input id="mnt"><label>مقصد</label><select id="mns">${l
      .map((x) => `<option value="#${esc(x.id)}">${esc(secName(x.id))}</option>`)
      .join('')}<option value="#contact">تماس با ما</option><option value="">لینک دلخواه (پایین بنویسید)</option></select><input id="mnu" placeholder="لینک دلخواه" style="direction:ltr;text-align:left"><button class="btn s w" data-act="mnadd" style="margin-top:8px">افزودن به منو</button><button class="btn s g w" data-act="mnreset" style="margin-top:6px">بازگردانی منوی پیش‌فرض</button>`;
  return h;
}

function adminView(): void {
  if (!authState.isAdmin) {
    adminLoginPrompt();
    return;
  }

  const tabs: [string, string][] = [
    ['stats', '📊 آمار'],
    ['products', '📦 محصولات'],
    ['orders', '🧾 سفارش‌ها'],
    ['users', '👤 کاربران'],
    ['codes', '🏷 تخفیف'],
    ['design', '🎨 طراحی'],
    ['settings', '🔧 تنظیمات'],
    ['admins', '🛡 مدیران و انتقال'],
  ];

  let body = '';
  const s = storeSettings;

  if (tabCur === 'stats') {
    body = statsHtml();
  } else if (tabCur === 'design') {
    body = designHtml();
  } else if (tabCur === 'products') {
    const e = (editId ? findProduct(editId) : null) || ({} as Partial<Product>);
    body =
      `<div class="oc"><b>${editId ? 'ویرایش محصول' : 'محصول جدید'}</b>` +
      `<label>نام</label><input id="pn" value="${esc(e.name || '')}">` +
      `<div class="row"><div><label>دسته</label><input id="pc" value="${esc(e.cat || '')}" placeholder="موس، کیبورد..."></div><div><label>ایموجی</label><input id="pi" value="${esc(e.icon || '🎮')}"></div></div>` +
      `<div class="row"><div><label>قیمت فعلی / تخفیف‌خورده (تومان)</label><input id="pp" inputmode="numeric" value="${e.price != null ? e.price : ''}"></div><div><label>قیمت اصلی / قبل از تخفیف</label><input id="pop" inputmode="numeric" value="${e.oldPrice || ''}" placeholder="اختیاری"></div></div>` +
      `<label>پایان تخفیف ویژه (اختیاری)</label><input id="pse" type="datetime-local" value="${toLocalInput(e.saleEnd || 0)}">` +
      `<div class="hint">اگر پر کنید، تایمر شمارش معکوس نمایش داده می‌شود و بعد از این زمان قیمت خودکار به «قیمت قبل از تخفیف» برمی‌گردد.</div>` +
      `<label>موجودی</label><input id="ps" inputmode="numeric" value="${e.stock != null ? e.stock : ''}">` +
      `<label>مدل / رنگ‌ها (با ویرگول جدا کنید)</label><input id="pv" value="${esc((e.vars || []).join('، '))}" placeholder="مشکی، سفید">` +
      `<label>نمایش سه‌بعدی محصول</label><select id="pmd">${Object.keys(MODELS)
        .map((k) => `<option value="${k}"${(e.model || 'auto') === k ? ' selected' : ''}>${MODELS[k]}</option>`)
        .join('')}</select>` +
      `<label>توضیح</label><textarea id="pd">${esc(e.desc || '')}</textarea>` +
      `<label>برچسب محصول</label><select id="ptg">${['', 'پرفروش', 'جدید']
        .map((k) => `<option value="${k}"${(e.tag || '') === k ? ' selected' : ''}>${k || 'بدون برچسب'}</option>`)
        .join('')}</select>` +
      `<label>مشخصات فنی (هر خط: عنوان: مقدار)</label><textarea id="psp" placeholder="برند: ...">${esc(e.specs || '')}</textarea>` +
      `<label>عکس‌ها در Firebase Storage (تا ۴ عکس، حداکثر ۵ مگابایت)</label><input id="pimg" type="file" accept="image/*" multiple>` +
      (imgUploadProgress !== null ? `<div class="hint" style="color:var(--b)">در حال آپلود تصویر... ${fa(imgUploadProgress)}٪</div>` : '') +
      `<div id="thumbs">${thumbsHtml()}</div>` +
      `<label>🎬 ویدیوی محصول در Firebase Storage (کمتر از ۱ دقیقه، حداکثر ۲۵ مگابایت)</label><input id="pvid" type="file" accept="video/*"><div id="vstat" class="hint">${vstatHtml()}</div>` +
      `<div class="row" style="margin-top:12px"><button class="btn s" data-act="psave">ذخیره در Firestore</button>${
        editId ? '<button class="btn s g" data-act="pcancel">انصراف</button>' : ''
      }</div></div>` +
      bulkHtml() +
      productsList
        .map(
          (p) =>
            `<div class="it"><div class="ic">${pmedia(p)}</div><div class="in"><b>${esc(p.name)}${saleOn(p) ? ' ⏳' : ''}</b><span>${money(p.price)} · موجودی ${fa(p.stock)}</span></div><button class="btn s g" data-act="pdup" data-id="${esc(p.id)}">⧉</button><button class="btn s g" data-act="phide" data-id="${esc(p.id)}">${p.hidden ? '🚫' : '👁'}</button><button class="btn s g" data-act="pedit" data-id="${esc(p.id)}">✏️</button><button class="btn s r" data-act="pdel" data-id="${esc(p.id)}">🗑</button></div>`
        )
        .join('');
  } else if (tabCur === 'orders') {
    const os = orderList();
    body =
      `<div class="chips"><button class="chip${ofs === 'all' ? ' on' : ''}" data-act="ofs" data-s="all">همه</button>${Object.keys(STATUS_LABELS)
        .map((k) => `<button class="chip${ofs === k ? ' on' : ''}" data-act="ofs" data-s="${k}">${STATUS_LABELS[k as OrderStatus]}</button>`)
        .join('')}</div>` +
      `<input id="osrch" placeholder="جستجو: کد، نام یا موبایل (و Enter)" value="${esc(ofq)}"><div style="height:8px"></div>` +
      `<button class="btn s g w" data-act="csv">📥 دانلود لیست سفارش‌ها برای اکسل (${fa(os.length)} سفارش)</button><div style="height:10px"></div>` +
      (os.length
        ? os
            .map(
              (o) =>
                `<div class="oc"><div class="h"><b>${esc(o.code)}</b><span class="st ${o.status}">${STATUS_LABELS[o.status]}</span></div>` +
                `<div>${esc(o.customerName)} — <a style="color:var(--b)" href="tel:${esc(o.phone)}">${esc(o.phone)}</a></div><div class="hint">${esc(o.address)}${
                  o.note ? `<br>${esc(o.note)}` : ''
                }</div>` +
                `<div style="margin:6px 0">${o.items.map(itemTxt).join('، ')}</div>` +
                (o.discount ? `<div class="hint">تخفیف: ${money(o.discount)}${o.couponCode ? ` (${esc(o.couponCode)})` : ''}</div>` : '') +
                (o.shippingFee ? `<div class="hint">ارسال: ${money(o.shippingFee)}</div>` : '') +
                `<div class="hint">پرداخت: ${o.paymentMethod === 'card' ? 'کارت به کارت' : 'هماهنگی در پیام‌رسان'} · ${esc(o.dateFa)}</div>` +
                `<div style="color:var(--b);margin:4px 0 8px">${money(o.finalAmount)}</div>` +
                `<div class="row"><select data-act="ost" data-id="${esc(o.id)}">${Object.keys(STATUS_LABELS)
                  .map((k) => `<option value="${k}"${o.status === k ? ' selected' : ''}>${STATUS_LABELS[k as OrderStatus]}</option>`)
                  .join('')}</select><button class="btn s r" data-act="odel" data-id="${esc(o.id)}" style="flex:none">🗑</button></div>` +
                `<div class="row" style="margin-top:8px;flex-wrap:wrap"><button class="btn s g" data-act="inv" data-id="${esc(o.id)}">🧾 فاکتور</button><button class="btn s g" data-act="lbl" data-id="${esc(o.id)}">🏷 برچسب پستی</button><button class="btn s g" data-act="tg" data-id="${esc(o.id)}">تلگرام</button>${
                  s.rb ? `<button class="btn s g" data-act="rb" data-id="${esc(o.id)}">روبیکا</button>` : ''
                }</div></div>`
            )
            .join('')
        : '<div class="empty">سفارشی پیدا نشد</div>');
  } else if (tabCur === 'users') {
    const q = userFilterQ.toLowerCase();
    const list = adminUsersList.filter(
      (u) => !q || `${u.name} ${u.phone} ${u.email} ${u.uid}`.toLowerCase().includes(q)
    );
    body =
      `<input id="usrch" placeholder="جستجو نام، موبایل، ایمیل یا UID..." value="${esc(userFilterQ)}"><div style="height:10px"></div>` +
      (list.length
        ? list
            .map((u) => {
              const oc = adminOrders.filter((o) => o.customerId === u.uid).length;
              return `<div class="oc"><div class="h"><b>${esc(u.name || 'بدون نام')}</b><span class="hint">${fa(oc)} سفارش</span></div><div class="hint">${
                u.phone ? `موبایل: ${esc(u.phone)} · ` : ''
              }${esc(u.email || '')}</div>${u.addr ? `<div class="hint">آدرس: ${esc(u.addr)}</div>` : ''}<div class="hint" style="direction:ltr;text-align:right;font-size:11px">UID: ${esc(u.uid)}</div></div>`;
            })
            .join('')
        : '<div class="empty">کاربری ثبت نشده است</div>');
  } else if (tabCur === 'codes') {
    body =
      `<div class="oc"><b>کد تخفیف جدید</b><label>کد (مثلاً GAME10)</label><input id="kc" style="direction:ltr;text-align:left">` +
      `<div class="row"><div><label>نوع</label><select id="kt"><option value="percent">درصدی</option><option value="fixed">مبلغ ثابت</option></select></div><div><label>مقدار</label><input id="kv" inputmode="numeric" placeholder="10 یا 50000"></div></div>` +
      `<div style="height:10px"></div><button class="btn s" data-act="kadd">افزودن</button></div>` +
      (adminCoupons.length
        ? adminCoupons
            .map(
              (c) =>
                `<div class="it"><div class="in"><b style="direction:ltr;text-align:right">${esc(c.code)}</b><span>${
                  c.type === 'percent' ? `${fa(c.val)}٪` : money(c.val)
                } · ${c.on ? 'فعال' : 'غیرفعال'}</span></div><button class="btn s g" data-act="ktog" data-id="${esc(c.id)}">${
                  c.on ? 'غیرفعال' : 'فعال کن'
                }</button><button class="btn s r" data-act="kdel" data-id="${esc(c.id)}">🗑</button></div>`
            )
            .join('')
        : '<div class="empty">هنوز کدی نساخته‌اید</div>');
  } else if (tabCur === 'settings') {
    body =
      `<label>نام فروشگاه</label><input id="sn" value="${esc(s.name)}">` +
      `<label>تیتر صفحه اصلی</label><input id="stt" value="${esc(s.title)}"><label>زیرتیتر</label><input id="ssb" value="${esc(s.sub)}">` +
      `<div class="row"><div><label>رنگ سایت</label><select id="sth">${Object.keys(THEMES)
        .map((k) => `<option value="${k}"${s.theme === k ? ' selected' : ''}>${THEMES[k][2]}</option>`)
        .join('')}</select></div><div><label>مدل سه‌بعدی صفحه اول</label><select id="shr"><option value="all"${s.hero === 'all' ? ' selected' : ''}>همه وسایل</option><option value="headset"${s.hero === 'headset' ? ' selected' : ''}>فقط هدست</option><option value="logo"${s.hero === 'logo' ? ' selected' : ''}>لوگوی P</option></select></div></div>` +
      `<div class="row"><div><label>آیدی تلگرام (بدون @)</label><input id="stg" value="${esc(s.tg)}" style="direction:ltr;text-align:left"></div><div><label>آیدی روبیکا (بدون @)</label><input id="srb" value="${esc(s.rb)}" placeholder="خالی = غیرفعال" style="direction:ltr;text-align:left"></div></div>` +
      `<label>اینستاگرام (آیدی یا لینک)</label><input id="sig" value="${esc(s.ig)}" style="direction:ltr;text-align:left">` +
      `<div class="row"><div><label>شماره تماس</label><input id="sph" inputmode="tel" value="${esc(s.phone)}"></div><div><label>شماره واتساپ</label><input id="swa" inputmode="tel" value="${esc(s.wa)}"></div></div>` +
      `<div class="row"><div><label>شماره کارت</label><input id="scd" inputmode="numeric" value="${esc(s.card)}"></div><div><label>نام صاحب کارت</label><input id="sco" value="${esc(s.cardOwner)}"></div></div>` +
      `<div class="row"><div><label>هزینه ارسال (تومان)</label><input id="ssh" inputmode="numeric" value="${s.ship}"></div><div><label>ارسال رایگان از مبلغ</label><input id="sfo" inputmode="numeric" value="${s.freeOver}"></div></div>` +
      `<label>هشدار موجودی کم</label><input id="slo" inputmode="numeric" value="${s.low}">` +
      `<label>متن «درباره ما»</label><textarea id="sab">${esc(s.about)}</textarea>` +
      `<label>سوالات متداول (هر خط: سوال|جواب)</label><textarea id="sfq" style="min-height:110px">${esc(s.faq)}</textarea>` +
      `<label>🚚 ارسال، ضمانت و مرجوعی</label><textarea id="ssi" style="min-height:110px">${esc(s.shipInfo)}</textarea>` +
      `<label>📢 اعلامیه (بالای سایت)</label><textarea id="san">${esc(s.ann)}</textarea><button class="btn s g" data-act="annclr" style="margin-top:6px">🗑 پاک کردن اعلامیه</button>` +
      `<div style="height:12px"></div><button class="btn s w" data-act="ssave">ذخیره تنظیمات در Firebase</button>` +
      `<div class="oc" style="margin-top:16px"><b>🔔 ارسال اعلان همگانی به مشتریان</b><label>عنوان اعلان</label><input id="bct" placeholder="تخفیف ویژه!"><label>متن پیام</label><textarea id="bcm"></textarea><div style="height:8px"></div><button class="btn s w" data-act="bcsend">ارسال اعلان</button></div>`;
  } else {
    const legacy = inspectLegacyLocalStorage();
    body =
      `<div class="oc"><b>🛡 مدیران مجاز (Firebase Auth + Rules / Custom Claims)</b>` +
      `<div class="hint" style="margin-bottom:8px">وضعیت احراز هویت فعلی: <b>${
        authState.adminSource === 'claim'
          ? 'Custom Claim تاییدشده'
          : authState.adminSource === 'bootstrap'
          ? 'مالک اصلی پروژه'
          : 'فهرست مدیران مجاز'
      }</b></div>` +
      adminRegistry
        .map(
          (a) =>
            `<div class="it"><div class="in"><b>${esc(a.name)}${a.uid === authState.user?.uid ? ' (شما)' : ''}</b><span style="direction:ltr;display:block">${esc(a.email || a.uid)}</span></div>${
              a.uid === authState.user?.uid ? '' : `<button class="btn s r" data-act="adel" data-id="${esc(a.uid)}">حذف</button>`
            }</div>`
        )
        .join('') +
      `</div>` +
      `<div class="oc"><b>➕ افزودن مدیر جدید</b><p class="hint">ابتدا کاربر با گوگل یا موبایل وارد شود و UID خود را از بخش «حساب کاربری» کپی کند. برای فعال‌سازی Custom Claims در سطح Firebase Auth، اسکریپت <code>scripts/set-admin-claim.mjs</code> یا Cloud Functions را نیز اجرا کنید.</p>` +
      `<label>UID کاربر Firebase</label><input id="aduid" style="direction:ltr;text-align:left">` +
      `<label>نام مدیر</label><input id="adn"><label>ایمیل (اختیاری)</label><input id="ade" style="direction:ltr;text-align:left">` +
      `<div style="height:10px"></div><button class="btn s" data-act="aadd">ثبت مدیر</button></div>` +
      `<div class="oc"><b>🔄 مهاجرت امن اطلاعات نسخه قبلی (localStorage)</b>` +
      `<div class="hint">محصولات یافت‌شده در مرورگر: ${fa(legacy.productsCount)} · تنظیمات: ${legacy.hasSettings ? 'دارد' : 'ندارد'}<br>اطلاعات قبلی مرورگر پاک نمی‌شوند و رمزهای قدیمی مشتریان منتقل نمی‌شوند.</div>` +
      `<div style="height:8px"></div><button class="btn s w" id="migBtn" data-act="migrate">انتقال ایمن محصولات و تنظیمات به Firebase</button></div>` +
      `<h3 class="t" style="font-size:15px;margin-top:20px">پشتیبان‌گیری JSON</h3>` +
      `<button class="btn s g w" data-act="bk">دانلود نسخه پشتیبان ابری</button>`;
  }

  sheet(
    `<h3 class="t">⚙️ پنل مدیریت ابری</h3><div class="tabs">${tabs
      .map((t) => `<button class="tab${tabCur === t[0] ? ' on' : ''}" data-act="atabm" data-t="${t[0]}">${t[1]}</button>`)
      .join('')}</div>${body}`,
    'admin',
    curSheet === 'admin'
  );

  if (!alerted) {
    alerted = true;
    const lw = lowList();
    if (lw.length) {
      setTimeout(() => toast(`⚠️ ${fa(lw.length)} محصول موجودی کم دارد`), 350);
    }
  }
}

async function saveProductAction(): Promise<void> {
  const n = val('pn');
  const pr = parseInt(en(val('pp')), 10);
  const st = parseInt(en(val('ps')), 10);
  const op = parseInt(en(val('pop')), 10) || 0;

  if (!n) return toast('نام محصول را وارد کنید');
  if (isNaN(pr) || pr < 0) return toast('قیمت معتبر نیست');
  if (isNaN(st) || st < 0) return toast('موجودی معتبر نیست');

  const se = val('pse');
  let sale = 0;
  if (se) {
    sale = new Date(se).getTime();
    if (isNaN(sale)) sale = 0;
  }

  const vars = val('pv')
    .split(/[,،]/)
    .map((x) => x.trim())
    .filter(Boolean);

  try {
    await saveProduct(
      {
        name: n,
        cat: val('pc'),
        icon: val('pi') || '🎮',
        price: pr,
        originalPrice: Math.max(pr, op),
        oldPrice: op,
        saleEnd: sale,
        stock: st,
        desc: val('pd'),
        tag: val('ptg'),
        specs: val('psp'),
        vars,
        model: (val('pmd') as Product['model']) || 'auto',
        imgs: tmpImgs.slice(),
        video: tmpVideo || '',
        hidden: editId ? Boolean(findProduct(editId)?.hidden) : false,
      },
      editId || editingTempProdId || undefined
    );
    editId = null;
    editingTempProdId = '';
    tmpImgs = [];
    tmpVideo = '';
    toast('محصول در Firebase ذخیره شد ✓');
    adminView();
  } catch (err) {
    toast(err instanceof Error ? err.message : 'خطا در ذخیره محصول');
  }
}

// ==================== CSV & Print ====================
function csvCell(v: unknown): string {
  let s = String(v == null ? '' : v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

function exportCsv(): void {
  const list = orderList();
  if (!list.length) return toast('سفارشی برای خروجی نیست');
  const head = [
    'کد سفارش',
    'تاریخ',
    'نام',
    'موبایل',
    'آدرس',
    'محصولات',
    'جمع کالاها',
    'تخفیف',
    'ارسال',
    'مبلغ نهایی',
    'روش پرداخت',
    'وضعیت',
    'توضیحات',
  ];
  const rows = [head.map(csvCell).join(',')];
  list.forEach((o) => {
    rows.push(
      [
        csvCell(o.code),
        csvCell(o.dateFa),
        csvCell(o.customerName),
        /^\d+$/.test(o.phone) ? `="${o.phone}"` : csvCell(o.phone),
        csvCell(o.address),
        csvCell(o.items.map((i) => `${i.name}${i.v ? ` (${i.v})` : ''} x${i.qty}`).join(' | ')),
        o.subtotal,
        o.discount || 0,
        o.shippingFee || 0,
        o.finalAmount,
        csvCell(o.paymentMethod === 'card' ? 'کارت به کارت' : 'هماهنگی در پیام‌رسان'),
        csvCell(STATUS_LABELS[o.status]),
        csvCell(o.note || ''),
      ].join(',')
    );
  });
  downloadFile('pixershop-orders.csv', `\uFEFF${rows.join('\r\n')}`, 'text/csv;charset=utf-8');
  toast('فایل اکسل دانلود شد ✓');
}

function printHtml(html: string): void {
  const pa = $('#pa');
  if (!pa) return;
  pa.innerHTML = html;
  document.body.classList.add('printing');
  setTimeout(() => {
    try {
      window.print();
    } catch {
      toast('چاپ در این مرورگر پشتیبانی نمی‌شود');
    }
  }, 80);
}

function invoiceHtml(o: Order): string {
  const s = storeSettings;
  return (
    `<div class="inv"><h2>فاکتور فروش — ${esc(s.name)}</h2>` +
    `<div class="ir"><span>کد سفارش: <b>${esc(o.code)}</b></span><span>تاریخ: ${esc(o.dateFa)}</span></div>` +
    `<div class="ir"><span>مشتری: <b>${esc(o.customerName)}</b></span><span>موبایل: ${esc(o.phone)}</span></div>` +
    `<div>آدرس: ${esc(o.address)}</div>` +
    `<table><thead><tr><th>#</th><th>کالا</th><th>تعداد</th><th>قیمت واحد (تومان)</th><th>مبلغ (تومان)</th></tr></thead><tbody>` +
    o.items
      .map(
        (it, i) =>
          `<tr><td>${fa(i + 1)}</td><td>${esc(it.name)}${it.v ? ` (${esc(it.v)})` : ''}</td><td>${fa(it.qty)}</td><td>${fa(it.price)}</td><td>${fa(it.price * it.qty)}</td></tr>`
      )
      .join('') +
    `</tbody></table>` +
    `<div class="tt"><span>جمع کالاها</span><span>${money(o.subtotal)}</span></div>` +
    (o.discount ? `<div class="tt"><span>تخفیف${o.couponCode ? ` (${esc(o.couponCode)})` : ''}</span><span>−${money(o.discount)}</span></div>` : '') +
    (o.shippingFee ? `<div class="tt"><span>هزینه ارسال</span><span>${money(o.shippingFee)}</span></div>` : '') +
    `<div class="tt"><b>مبلغ نهایی</b><b>${money(o.finalAmount)}</b></div>` +
    `<div class="tt"><span>روش پرداخت</span><span>${o.paymentMethod === 'card' ? 'کارت به کارت' : 'هماهنگی در پیام‌رسان'}</span></div>` +
    `<p style="margin-top:18px">با تشکر از خرید شما</p></div>`
  );
}

function labelHtml(o: Order): string {
  const s = storeSettings;
  const from = s.name + (s.phone ? ` — ${s.phone}` : '');
  const cnt = o.items.reduce((a, i) => a + i.qty, 0);
  return `<div class="lbl"><div>گیرنده: <span class="big2">${esc(o.customerName)}</span></div><div>موبایل: <span class="big2">${esc(o.phone)}</span></div><div>آدرس: ${esc(o.address)}</div><hr><div>فرستنده: ${esc(from)}</div><div>کد سفارش: <b>${esc(o.code)}</b> · ${fa(cnt)} عدد کالا</div></div>`;
}

// ==================== Actions Registry ====================
const ACT: Record<string, (d: DOMStringMap) => void | Promise<void>> = {
  close: closeSheet,
  goshop: () => $('#shop')?.scrollIntoView({ behavior: 'smooth' }),
  cat: (d) => {
    cat = d.c || 'همه';
    renderShop(true);
  },
  add: (d) => {
    if (d.id) void addCart(d.id, '');
  },
  pd: (d) => {
    if (d.id) detailView(d.id);
  },
  dimg: (d) => {
    sel.i = Number(d.i || 0);
    sel.vid = false;
    renderDetail(true);
  },
  dvid: () => {
    sel.vid = true;
    sel.td = false;
    renderDetail(true);
  },
  vdel: async () => {
    if (tmpVideo) await deleteStorageByUrl(tmpVideo);
    tmpVideo = '';
    const vs = document.getElementById('vstat');
    if (vs) vs.innerHTML = vstatHtml();
  },
  dvar: (d) => {
    sel.v = d.v || '';
    renderDetail(true);
  },
  dadd: async () => {
    if (await addCart(sel.id, sel.v)) closeSheet();
  },
  qbuy: async () => {
    if (await addCart(sel.id, sel.v)) {
      closeSheet();
      cartView();
    }
  },
  v3on: () => {
    sel.td = true;
    renderDetail(true);
  },
  v3off: () => {
    sel.td = false;
    renderDetail(true);
  },
  wish: (d) => {
    if (d.id) void toggleWish(d.id);
  },
  cmp: (d) => {
    if (d.id) toggleCmp(d.id);
  },
  wishview: wishView,
  cmpview: cmpView,
  cmpclear: () => {
    saveCmp([]);
    syncBtns();
    if (curSheet === 'cmp') closeSheet();
  },
  theme: () => {
    const t = document.documentElement.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
    setTheme(t, true);
  },
  cart: cartView,
  qty: (d) => {
    if (d.id) void changeQty(d.id, d.v || '', Number(d.d || 0));
  },
  code: applyCode,
  order: placeOrder,
  tg: (d) => {
    if (d.id) sendTg(d.id);
  },
  rb: (d) => {
    if (d.id) sendRb(d.id);
  },
  copycard: () => {
    copyText(en(storeSettings.card).replace(/\s/g, ''));
    toast('کپی شد ✓');
  },
  account: accountView,
  openadmin: () => {
    tabCur = 'stats';
    adminView();
  },
  atab: (d) => {
    authLoginTab = d.t === 'google' ? 'google' : 'phone';
    phoneOtpSentTo = '';
    accountView();
  },
  sendotp: async () => {
    const p = en(val('ap'));
    const btn = document.getElementById('sendOtpBtn') as HTMLButtonElement | null;
    if (btn) btn.disabled = true;
    try {
      const e164 = await sendPhoneOtpCode(p, 'ps-recaptcha');
      phoneOtpSentTo = e164;
      toast('کد تأیید پیامکی ارسال شد ✓');
      accountView();
    } catch (err) {
      toast(mapAuthErrorMessage(err));
      if (btn) btn.disabled = false;
    }
  },
  verifyotp: async () => {
    const code = val('otp');
    const btn = document.getElementById('verifyOtpBtn') as HTMLButtonElement | null;
    if (btn) btn.disabled = true;
    try {
      const user = await confirmPhoneOtpCode(code);
      phoneOtpSentTo = '';
      await upsertUserProfile(user.uid, {
        phone: e164ToLocalIranPhone(user.phoneNumber),
      });
      toast('با موفقیت وارد شدید ✓');
      if (guestAuthReturnToCart) {
        guestAuthReturnToCart = false;
        cartView();
      } else {
        accountView();
      }
    } catch (err) {
      toast(mapAuthErrorMessage(err));
      if (btn) btn.disabled = false;
    }
  },
  resetotp: () => {
    phoneOtpSentTo = '';
    accountView();
  },
  glogin: async () => {
    try {
      const user = await loginWithGoogle();
      await upsertUserProfile(user.uid, {
        name: user.displayName || '',
        email: user.email || '',
      });
      toast('وارد شدید ✓');
      if (guestAuthReturnToCart) {
        guestAuthReturnToCart = false;
        cartView();
      } else {
        accountView();
      }
    } catch (err) {
      toast(mapAuthErrorMessage(err));
    }
  },
  glogin_admin: async () => {
    try {
      await loginWithGoogle();
      setTimeout(() => {
        if (authState.isAdmin) adminView();
        else adminLoginPrompt();
      }, 300);
    } catch (err) {
      toast(mapAuthErrorMessage(err));
    }
  },
  copyuid: (d) => {
    if (d.uid) {
      copyText(d.uid);
      toast('UID کپی شد ✓');
    }
  },
  saveaddr: async () => {
    if (!authState.user) return;
    const phone = en(val('uph'));
    await upsertUserProfile(authState.user.uid, {
      name: val('unm'),
      phone,
      addr: val('ua'),
    });
    toast('اطلاعات پروفایل ذخیره شد ✓');
  },
  logout: async () => {
    await logoutUser();
    draft = { on: '', op: '', oa: '', oo: '', cc: '', pay: '' };
    appliedCoupon = null;
    accountView();
  },
  admin: () => (authState.isAdmin ? adminView() : adminLoginPrompt()),
  atabm: (d) => {
    tabCur = d.t || 'stats';
    editId = null;
    editingTempProdId = '';
    tmpImgs = [];
    tmpVideo = '';
    adminView();
  },
  stp: (d) => {
    stp = Number(d.n || 7);
    adminView();
  },
  goneworders: () => {
    tabCur = 'orders';
    ofs = 'new';
    adminView();
  },
  psave: saveProductAction,
  pedit: (d) => {
    editId = d.id || null;
    editingTempProdId = editId || '';
    const p = editId ? findProduct(editId) : null;
    tmpImgs = p ? p.imgs.slice() : [];
    tmpVideo = (p && p.video) || '';
    adminView();
  },
  pcancel: () => {
    editId = null;
    editingTempProdId = '';
    tmpImgs = [];
    tmpVideo = '';
    adminView();
  },
  pdel: async (d) => {
    const p = d.id ? findProduct(d.id) : null;
    if (!p || !confirm('این محصول و رسانه‌های آن حذف شوند؟')) return;
    await deleteProduct(p);
    toast('محصول حذف شد');
  },
  rmimg: async (d) => {
    const idx = Number(d.i);
    const removed = tmpImgs.splice(idx, 1)[0];
    if (removed) void deleteStorageByUrl(removed);
    const th = $('#thumbs');
    if (th) th.innerHTML = thumbsHtml();
  },
  pdup: async (d) => {
    const p = d.id ? findProduct(d.id) : null;
    if (!p) return;
    await saveProduct({
      name: `${p.name} (کپی)`,
      cat: p.cat,
      icon: p.icon,
      desc: p.desc,
      price: p.price,
      originalPrice: p.originalPrice,
      oldPrice: p.oldPrice,
      saleEnd: p.saleEnd,
      stock: p.stock,
      imgs: p.imgs.slice(),
      video: p.video,
      vars: p.vars.slice(),
      model: p.model,
      tag: p.tag,
      specs: p.specs,
      hidden: p.hidden,
    });
    toast('تکثیر شد ✓');
  },
  phide: async (d) => {
    const p = d.id ? findProduct(d.id) : null;
    if (!p) return;
    await toggleProductVisibility(p);
    toast(!p.hidden ? 'محصول مخفی شد' : 'محصول دوباره نمایش داده می‌شود');
  },
  bkon: async () => {
    const c = val('bkc');
    const pct = parseInt(en(val('bkp')), 10);
    if (!(pct >= 1 && pct <= 90)) return toast('درصد را بین ۱ تا ۹۰ بنویسید');
    const count = productsList.filter((p) => !c || p.cat === c).length;
    if (!confirm(`تخفیف ${fa(pct)}٪ روی ${fa(count)} محصول اعمال شود؟`)) return;
    await applyBulkDiscount(productsList, c, pct);
    toast('تخفیف گروهی اعمال شد ✓');
  },
  bkoff: async () => {
    const c = val('bkc');
    const count = productsList.filter((p) => !c || p.cat === c).length;
    if (!confirm(`حذف تخفیف از ${fa(count)} محصول انجام شود؟`)) return;
    await applyBulkDiscount(productsList, c, null);
    toast('تخفیف‌ها حذف شدند ✓');
  },
  ofs: (d) => {
    ofs = d.s || 'all';
    adminView();
  },
  odel: async (d) => {
    if (!d.id || !confirm('این سفارش حذف شود؟')) return;
    await deleteOrder(d.id);
    toast('سفارش حذف شد');
  },
  csv: exportCsv,
  inv: (d) => {
    const o = d.id ? findOrderAny(d.id) : null;
    if (o) printHtml(invoiceHtml(o));
  },
  lbl: (d) => {
    const o = d.id ? findOrderAny(d.id) : null;
    if (o) printHtml(labelHtml(o));
  },
  kadd: async () => {
    const c = val('kc').replace(/\s/g, '');
    const v = parseInt(en(val('kv')), 10);
    const t = val('kt') === 'fixed' ? 'fixed' : 'percent';
    if (!c || !/^[a-zA-Z0-9_\-]+$/.test(c)) return toast('کد باید انگلیسی/عددی معتبر باشد');
    if (isNaN(v) || v <= 0) return toast('مقدار معتبر نیست');
    if (t === 'percent' && v > 100) return toast('درصد حداکثر ۱۰۰ است');
    await saveCoupon(c, t, v);
    toast('کد تخفیف در Firestore ثبت شد ✓');
  },
  ktog: async (d) => {
    const c = adminCoupons.find((x) => x.id === d.id);
    if (c) await toggleCoupon(c);
  },
  kdel: async (d) => {
    if (d.id) await deleteCoupon(d.id);
  },
  rvsubmit: async () => {
    if (!authState.user) {
      toast('برای ثبت نظر ابتدا وارد حساب کاربری شوید');
      accountView();
      return;
    }
    const name = val('rvn') || userProfile?.name || authState.user.displayName || 'مشتری';
    const rating = parseInt(val('rvr') || '5', 10);
    const text = val('rvt');
    if (!text) return toast('متن نظر را بنویسید');
    await addProductReview(sel.id, { name, rating, text });
    toast('نظر شما با موفقیت ثبت شد ✓');
  },
  rvdel: async (d) => {
    if (!d.rid || !confirm('این نظر حذف شود؟')) return;
    await deleteProductReview(sel.id, d.rid);
    toast('نظر حذف شد');
  },
  pshare: () => {
    const u = `${location.origin}${location.pathname}#p-${sel.id}`;
    const t = findProduct(sel.id);
    if (navigator.share) {
      navigator.share({ title: t ? t.name : '', url: u }).catch(() => {});
    } else {
      copyText(u);
      toast('لینک محصول کپی شد ✓');
    }
  },
  qr: () => {
    sheet(
      `<h3 class="t" style="text-align:center">📱 QR سایت</h3><div style="background:#fff;padding:10px;border-radius:16px;max-width:300px;margin:12px auto">${QR_SVG}</div><p class="hint" style="text-align:center;direction:ltr;word-break:break-all">${QR_URL}</p><p class="hint" style="text-align:center">با دوربین گوشی اسکن کنید</p><button class="btn w" data-act="qrcopy">کپی لینک سایت</button>`,
      'qr'
    );
  },
  qrcopy: () => {
    copyText(QR_URL);
    toast('لینک سایت کپی شد ✓');
  },
  menu: () => {
    const dr = $('#drawer');
    const bk = $('#dbk');
    if (dr) dr.hidden = false;
    if (bk) bk.hidden = false;
    renderMenu();
  },
  mclose: closeDrawer,
  lyup: async (d) => {
    const s = { ...storeSettings };
    const l = layoutOf(s);
    const i = Number(d.i);
    if (i > 0) {
      const t = l[i];
      l[i] = l[i - 1];
      l[i - 1] = t;
    }
    s.layout = l;
    await saveStoreSettings(s);
  },
  lydn: async (d) => {
    const s = { ...storeSettings };
    const l = layoutOf(s);
    const i = Number(d.i);
    if (i < l.length - 1) {
      const t = l[i];
      l[i] = l[i + 1];
      l[i + 1] = t;
    }
    s.layout = l;
    await saveStoreSettings(s);
  },
  lytg: async (d) => {
    const s = { ...storeSettings };
    const l = layoutOf(s);
    const i = Number(d.i);
    if (l[i]) l[i].on = !l[i].on;
    s.layout = l;
    await saveStoreSettings(s);
  },
  csadd: async () => {
    const t = val('cst');
    if (!t) return toast('عنوان را بنویسید');
    const s = { ...storeSettings };
    s.custom = (s.custom || []).concat([
      {
        id: String(Date.now()),
        title: t.slice(0, 60),
        text: val('csx').slice(0, 1000),
        btn: val('csb').slice(0, 30),
        link: val('csl'),
      },
    ]);
    s.layout = layoutOf(s);
    await saveStoreSettings(s);
  },
  csdel: async (d) => {
    const s = { ...storeSettings };
    s.custom = (s.custom || []).filter((c) => c.id !== d.i);
    s.layout = layoutOf(s);
    await saveStoreSettings(s);
  },
  mnadd: async () => {
    const t = val('mnt');
    const a = val('mns') || val('mnu');
    if (!t || !a) return toast('عنوان و مقصد را بنویسید');
    const s = { ...storeSettings };
    s.menu = menuOf(s).slice().concat([{ t: t.slice(0, 30), a }]);
    await saveStoreSettings(s);
  },
  mndel: async (d) => {
    const s = { ...storeSettings };
    const m = menuOf(s).slice();
    m.splice(Number(d.i), 1);
    s.menu = m;
    await saveStoreSettings(s);
  },
  mnreset: async () => {
    await saveStoreSettings({ ...storeSettings, menu: null });
  },
  cpset: async () => {
    const t = val('cpt');
    const e = new Date(val('cpe')).getTime();
    if (!t || isNaN(e) || e <= Date.now()) return toast('متن و یک زمان پایان در آینده بنویسید');
    await saveStoreSettings({ ...storeSettings, camp: { text: t.slice(0, 80), end: e } });
    toast('کمپین ذخیره شد ✓');
  },
  cpclr: async () => {
    await saveStoreSettings({ ...storeSettings, camp: null });
    toast('کمپین حذف شد');
  },
  annclr: async () => {
    await saveStoreSettings({ ...storeSettings, ann: '' });
    toast('اعلامیه پاک شد ✓');
  },
  ssave: async () => {
    const lo = parseInt(en(val('slo')), 10);
    await saveStoreSettings({
      ...storeSettings,
      name: val('sn') || DEFAULT_SETTINGS.name,
      title: val('stt'),
      sub: val('ssb'),
      theme: (val('sth') as StoreSettings['theme']) || 'purple',
      hero: (val('shr') as StoreSettings['hero']) || 'all',
      tg: val('stg').replace('@', '') || DEFAULT_SETTINGS.tg,
      rb: val('srb').replace(/@/g, ''),
      phone: val('sph'),
      wa: val('swa'),
      ig: val('sig'),
      card: val('scd'),
      cardOwner: val('sco'),
      ship: parseInt(en(val('ssh')), 10) || 0,
      freeOver: parseInt(en(val('sfo')), 10) || 0,
      low: isNaN(lo) ? 3 : Math.max(0, lo),
      about: val('sab'),
      faq: val('sfq'),
      ann: val('san'),
      shipInfo: val('ssi'),
    });
    toast('تنظیمات در Firebase ذخیره شد ✓');
  },
  bcsend: async () => {
    const title = val('bct');
    const message = val('bcm');
    if (!title || !message) return toast('عنوان و متن اعلان را وارد کنید');
    await sendBroadcastNotification(title, message);
    toast('اعلان همگانی ارسال شد ✓');
  },
  aadd: async () => {
    const uid = val('aduid');
    const name = val('adn');
    const email = val('ade');
    if (!uid || !name) return toast('UID و نام مدیر را وارد کنید');
    await addAdminRecord({ uid, name, email, role: 'admin' });
    toast('مدیر مجاز اضافه شد ✓');
  },
  adel: async (d) => {
    if (!d.id || d.id === authState.user?.uid) return;
    if (!confirm('این مدیر حذف شود؟')) return;
    await removeAdminRecord(d.id);
    toast('مدیر حذف شد');
  },
  notifread: async (d) => {
    if (!d.id) return;
    await markNotificationRead(d.id);
  },
  migrate: async () => {
    const btn = document.getElementById('migBtn') as HTMLButtonElement | null;
    if (btn) btn.disabled = true;
    try {
      const res = await migrateAdminLegacyData((msg) => {
        if (btn) btn.textContent = msg;
      });
      toast(`انتقال انجام شد ✓ (${fa(res.productsMigrated)} محصول، ${fa(res.couponsMigrated)} کد تخفیف)`);
      adminView();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'خطا در انتقال');
      if (btn) {
        btn.disabled = false;
        btn.textContent = 'انتقال ایمن محصولات و تنظیمات به Firebase';
      }
    }
  },
  bk: () => {
    downloadFile(
      'pixershop-cloud-backup.json',
      JSON.stringify({
        products: productsList,
        orders: adminOrders,
        coupons: adminCoupons,
        settings: storeSettings,
      })
    );
  },
  flt: (d) => {
    const k = d.k as 'stock' | 'deal';
    if (k === 'stock' || k === 'deal') FL[k] = !FL[k];
    renderFlt();
    renderGrid();
  },
  more: () => {
    shown += 12;
    renderGrid();
  },
  zoom: () => {
    const p = findProduct(sel.id);
    if (!p || !p.imgs.length) return;
    const zr = $('#zr');
    const zm = $('#zm');
    if (!zr || !zm) return;
    zr.innerHTML = p.imgs.map((u) => `<img src="${esc(u)}" alt="">`).join('');
    zm.hidden = false;
    const c = zr.children[sel.i || 0] as HTMLElement | undefined;
    if (c) c.scrollIntoView({ inline: 'center', block: 'nearest' });
  },
  zclose: () => {
    const zm = $('#zm');
    if (zm) zm.hidden = true;
  },
  install: () => {
    if (deferredInstallPrompt) {
      deferredInstallPrompt.prompt();
      deferredInstallPrompt = null;
      const btn = $('#instBtn');
      if (btn) btn.hidden = true;
    }
  },
};

// ==================== Boot & Subscriptions ====================
let unsubProducts: (() => void) | null = null;
let unsubUserProf: (() => void) | null = null;
let unsubUserOrders: (() => void) | null = null;
let unsubNotifs: (() => void) | null = null;
let unsubAdminOrders: (() => void) | null = null;
let unsubAdminCoupons: (() => void) | null = null;
let unsubAdminUsers: (() => void) | null = null;
let unsubAdmins: (() => void) | null = null;

function resubscribeProducts(): void {
  if (unsubProducts) unsubProducts();
  unsubProducts = subscribeProducts(authState.isAdmin, (prods) => {
    loadingShop = false;
    productsList = prods;
    renderShop(false);
    if (!hashDone) {
      const m = location.hash.match(/^#p-(.+)$/);
      if (m && findProduct(m[1])) {
        hashDone = true;
        detailView(m[1]);
      }
    }
    if (curSheet === 'admin') adminView();
    else if (curSheet === 'detail') renderDetail(true);
    else if (curSheet === 'cart') cartView();
  });
}

function setupEventListeners(): void {
  document.addEventListener('click', (e) => {
    const target = e.target as HTMLElement | null;
    if (!target) return;

    const mi = target.closest('[data-mi]') as HTMLElement | null;
    if (mi) {
      e.preventDefault();
      const x = menuOf(storeSettings)[Number(mi.dataset.mi)];
      closeDrawer();
      if (!x) return;
      if (/^#/.test(x.a)) {
        const t = document.querySelector(x.a);
        if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } else {
        openExternalTab(/^https?:\/\//i.test(x.a) ? x.a : `https://${x.a}`);
      }
      return;
    }

    if (target.id === 'dbk') {
      closeDrawer();
      return;
    }
    if (target.matches('#zr img')) {
      target.classList.toggle('z');
      return;
    }

    const r = target.closest('#drawer .mi') as HTMLElement | null;
    if (r && !r.hasAttribute('data-mi')) {
      const b = r.querySelector('button');
      if (b && !target.closest('button')) b.click();
    }
    if (target.closest('#drawer [data-act]') && !target.closest('[data-act=mclose]')) {
      setTimeout(closeDrawer, 0);
    }

    if (target.id === 'sheet') {
      closeSheet();
      return;
    }

    const actEl = target.closest('[data-act]') as HTMLElement | null;
    if (!actEl || actEl.tagName === 'SELECT') return;
    if (actEl.tagName === 'A') e.preventDefault();
    const fn = ACT[actEl.dataset.act || ''];
    if (fn) void fn(actEl.dataset);
  });

  document.addEventListener(
    'scroll',
    (e) => {
      const t = e.target as HTMLElement | null;
      if (t && t.classList && t.classList.contains('pmr')) {
        const c = t.parentNode?.querySelector('.pmc');
        if (c) {
          c.textContent = `${fa(Math.round(Math.abs(t.scrollLeft) / t.clientWidth) + 1)}/${fa(t.children.length)}`;
        }
      }
    },
    true
  );

  document.addEventListener('keydown', (e) => {
    const sh = $('#sheet');
    if (e.key === 'Escape' && sh && !sh.hidden) closeSheet();
  });

  window.addEventListener('afterprint', () => {
    document.body.classList.remove('printing');
    const pa = $('#pa');
    if (pa) pa.innerHTML = '';
  });

  document.addEventListener('input', (e) => {
    const t = e.target as HTMLInputElement | null;
    if (!t) return;
    if (t.id === 'q') renderGrid(false);
    if (t.id === 'on' || t.id === 'op' || t.id === 'oa' || t.id === 'oo' || t.id === 'cc') {
      draft[t.id as 'on' | 'op' | 'oa' | 'oo' | 'cc'] = t.value;
    }
    if (t.id === 'ap') draft.op = t.value;
    if (t.id === 'opay') draft.pay = t.value;
  });

  document.addEventListener('change', async (e) => {
    const t = e.target as HTMLInputElement | HTMLSelectElement | null;
    if (!t) return;

    if (t.id === 'sort') {
      renderGrid(true);
      return;
    }
    if (t.id === 'pf') {
      FL.pf = t.value;
      renderGrid();
      return;
    }
    if (t.id === 'osrch') {
      ofq = t.value.trim();
      adminView();
      return;
    }
    if (t.id === 'usrch') {
      userFilterQ = t.value.trim();
      adminView();
      return;
    }
    if (t.dataset && t.dataset.act === 'ost' && t.dataset.id) {
      const nextSt = t.value as OrderStatus;
      try {
        await updateOrderStatusTransaction(t.dataset.id, nextSt, STATUS_LABELS[nextSt]);
        toast('وضعیت سفارش به‌روزرسانی شد ✓');
      } catch (err) {
        toast(err instanceof Error ? err.message : 'خطا در تغییر وضعیت');
      }
      return;
    }
    if (t.id === 'pimg' && t instanceof HTMLInputElement && t.files?.length) {
      if (!editingTempProdId) {
        editingTempProdId = editId || `prod_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      }
      const files = Array.from(t.files);
      for (const f of files) {
        if (tmpImgs.length >= 4) {
          toast('حداکثر ۴ تصویر مجاز است');
          break;
        }
        try {
          const url = await uploadProductImage(editingTempProdId, f, (pct) => {
            imgUploadProgress = pct;
            if (curSheet === 'admin' && tabCur === 'products') {
              const pEl = document.querySelector('#sc .hint[style*="var(--b)"]');
              if (pEl) pEl.textContent = `در حال آپلود تصویر... ${fa(pct)}٪`;
            }
          });
          tmpImgs.push(url);
          imgUploadProgress = null;
          toast('تصویر در Storage آپلود شد ✓');
          const th = $('#thumbs');
          if (th) th.innerHTML = thumbsHtml();
        } catch (err) {
          imgUploadProgress = null;
          toast(err instanceof Error ? err.message : 'خطا در آپلود تصویر');
        }
      }
      t.value = '';
      return;
    }
    if (t.id === 'pvid' && t instanceof HTMLInputElement && t.files?.[0]) {
      if (!editingTempProdId) {
        editingTempProdId = editId || `prod_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      }
      const file = t.files[0];
      try {
        vidUploadProgress = 0;
        const vs = document.getElementById('vstat');
        if (vs) vs.innerHTML = vstatHtml();
        const url = await uploadProductVideo(editingTempProdId, file, (pct) => {
          vidUploadProgress = pct;
          const vEl = document.getElementById('vstat');
          if (vEl) vEl.innerHTML = vstatHtml();
        });
        vidUploadProgress = null;
        tmpVideo = url;
        toast('ویدیو در Storage آپلود شد ✓');
        const vEl = document.getElementById('vstat');
        if (vEl) vEl.innerHTML = vstatHtml();
      } catch (err) {
        vidUploadProgress = null;
        toast(err instanceof Error ? err.message : 'خطا در آپلود ویدیو');
        const vEl = document.getElementById('vstat');
        if (vEl) vEl.innerHTML = vstatHtml();
      }
      t.value = '';
    }
  });

  // 5-tap admin shortcut on logo
  let taps = 0;
  let tapT = 0;
  const logo = $('#logo');
  if (logo) {
    logo.addEventListener('click', () => {
      const n = Date.now();
      if (n - tapT > 2500) taps = 0;
      tapT = n;
      if (++taps >= 5) {
        taps = 0;
        void ACT.admin({});
      }
    });
  }

  // Scroll reveal
  const rvs = document.querySelectorAll('.rv');
  if (!('IntersectionObserver' in window)) {
    rvs.forEach((e) => e.classList.add('show'));
  } else {
    const io = new IntersectionObserver(
      (en) => {
        en.forEach((x) => {
          if (x.isIntersecting) {
            x.target.classList.add('show');
            io.unobserve(x.target);
          }
        });
      },
      { threshold: 0.08 }
    );
    rvs.forEach((e) => io.observe(e));
  }

  // PWA install prompt
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e as unknown as { prompt: () => void };
    const inst = $('#instBtn');
    if (inst) inst.hidden = false;
  });
}

export function initPixershop(): void {
  const savedTheme = localRead<string | null>('theme', null);
  setTheme(savedTheme === 'light' ? 'light' : 'dark', false);

  setupEventListeners();
  initHeroPointer();
  applyBrand();
  renderShop(true);

  setTimeout(() => {
    if (loadingShop) {
      loadingShop = false;
      renderShop(false);
    }
  }, 5000);

  // Live store settings subscription
  subscribeSettings((s) => {
    storeSettings = s;
    applyBrand();
    renderShop(false);
    if (curSheet === 'admin') adminView();
  });

  // Live auth + user + admin subscriptions
  subscribeAuth((nextAuth) => {
    const prevAdmin = authState.isAdmin;
    authState = nextAuth;

    if (unsubUserProf) {
      unsubUserProf();
      unsubUserProf = null;
    }
    if (unsubUserOrders) {
      unsubUserOrders();
      unsubUserOrders = null;
    }
    if (unsubNotifs) {
      unsubNotifs();
      unsubNotifs = null;
    }
    if (unsubAdminOrders) {
      unsubAdminOrders();
      unsubAdminOrders = null;
    }
    if (unsubAdminCoupons) {
      unsubAdminCoupons();
      unsubAdminCoupons = null;
    }
    if (unsubAdminUsers) {
      unsubAdminUsers();
      unsubAdminUsers = null;
    }
    if (unsubAdmins) {
      unsubAdmins();
      unsubAdmins = null;
    }

    if (nextAuth.user) {
      const uid = nextAuth.user.uid;
      unsubUserProf = subscribeUserProfile(uid, (prof) => {
        userProfile = prof;
        if (prof) {
          void syncLocalVisitorStateToCloudUser(uid, prof.cart, prof.wish);
        } else {
          void upsertUserProfile(uid, {
            name: nextAuth.user?.displayName || '',
            email: nextAuth.user?.email || '',
            phone: e164ToLocalIranPhone(nextAuth.user?.phoneNumber),
          });
        }
        updBadge();
        renderRecent();
        syncBtns();
        if (curSheet === 'account') accountView();
      });

      unsubUserOrders = subscribeUserOrders(uid, (ords) => {
        myOrders = ords;
        if (curSheet === 'account') accountView();
      });

      unsubNotifs = subscribeNotifications(uid, nextAuth.isAdmin, (items) => {
        notificationsList = items;
        if (curSheet === 'account') accountView();
      });
    } else {
      userProfile = null;
      myOrders = [];
      notificationsList = [];
    }

    if (nextAuth.isAdmin) {
      unsubAdminOrders = subscribeAllOrders((ords) => {
        adminOrders = ords;
        if (curSheet === 'admin') adminView();
      });
      unsubAdminCoupons = subscribeCoupons((cpns) => {
        adminCoupons = cpns;
        if (curSheet === 'admin') adminView();
      });
      unsubAdminUsers = subscribeAllUsers((us) => {
        adminUsersList = us;
        if (curSheet === 'admin') adminView();
      });
      unsubAdmins = subscribeAdmins((adms) => {
        adminRegistry = adms;
        if (curSheet === 'admin') adminView();
      });
    } else {
      adminOrders = [];
      adminCoupons = [];
      adminUsersList = [];
      adminRegistry = [];
    }

    if (!unsubProducts || prevAdmin !== nextAuth.isAdmin) {
      resubscribeProducts();
    }
    if (curSheet === 'account') accountView();
    if (curSheet === 'admin') adminView();
  });

  setInterval(tickCountdowns, 1000);
  setInterval(campTick, 1000);
  campTick();
}
