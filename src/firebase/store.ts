import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  limit,
  onSnapshot,
  runTransaction,
  serverTimestamp,
  writeBatch,
  Timestamp,
} from 'firebase/firestore';
import { db, auth } from './config';
import { handleFirestoreError, OperationType } from './errors';
import { deleteStorageByUrl } from './storage';

export type OrderStatus = 'new' | 'confirmed' | 'shipped' | 'delivered' | 'canceled';

export interface Product {
  id: string;
  legacyId?: number;
  name: string;
  cat: string;
  icon: string;
  desc: string;
  price: number;
  originalPrice: number;
  oldPrice: number;
  saleEnd: number;
  stock: number;
  imgs: string[];
  video: string;
  vars: string[];
  model: 'auto' | 'headset' | 'earbuds' | 'mouse' | 'keyboard' | 'box' | 'none';
  tag: string;
  specs: string;
  hidden: boolean;
  ratingAvg?: number;
  reviewCount?: number;
  lastOrderId?: string;
  createdAtMs: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ProductReview {
  id: string;
  uid: string;
  n: string;
  r: number;
  t: string;
  createdAtMs: number;
}

export interface CartItem {
  id: string; // productId
  v: string;  // variant
  q: number;  // quantity
}

export interface UserProfile {
  uid: string;
  name: string;
  phone: string;
  email: string;
  addr: string;
  cart: CartItem[];
  wish: string[];
  recent: string[];
  createdAtMs?: number;
}

export interface OrderItem {
  id: string;
  name: string;
  v: string;
  price: number;
  qty: number;
}

export interface Order {
  id: string;
  code: string;
  customerId: string;
  customerName: string;
  phone: string;
  address: string;
  note: string;
  items: OrderItem[];
  itemQuantities: Record<string, number>;
  subtotal: number;
  discount: number;
  couponCode: string;
  shippingFee: number;
  finalAmount: number;
  paymentMethod: 'tg' | 'card';
  status: OrderStatus;
  restocked: boolean;
  dateFa: string;
  migratedFromLocal?: boolean;
  ts: number;
}

export interface LayoutItem {
  id: string;
  on: boolean;
}

export interface CustomSection {
  id: string;
  title: string;
  text: string;
  btn?: string;
  link?: string;
}

export interface MenuItem {
  t: string;
  a: string;
}

export interface CampaignConfig {
  text: string;
  end: number;
}

export interface StoreSettings {
  name: string;
  title: string;
  sub: string;
  theme: 'purple' | 'red' | 'green' | 'pink';
  hero: 'all' | 'headset' | 'logo';
  tg: string;
  rb: string;
  ig: string;
  phone: string;
  wa: string;
  card: string;
  cardOwner: string;
  ship: number;
  freeOver: number;
  low: number;
  about: string;
  faq: string;
  shipInfo: string;
  ann: string;
  layout: LayoutItem[] | null;
  custom: CustomSection[];
  menu: MenuItem[] | null;
  camp: CampaignConfig | null;
}

export interface Coupon {
  id: string;
  code: string;
  type: 'percent' | 'fixed';
  val: number;
  on: boolean;
}

export interface AdminUser {
  uid: string;
  email: string;
  name: string;
  role: 'admin' | 'superadmin';
  addedBy?: string;
  createdAtMs?: number;
}

export interface AppNotification {
  id: string;
  targetUid: string;
  title: string;
  message: string;
  type: 'promo' | 'order' | 'system';
  orderId?: string;
  read: boolean;
  createdAtMs: number;
}

export const DEFAULT_SETTINGS: StoreSettings = {
  name: 'PIXERSHOP',
  title: 'دنیای گیمینگ ⚡',
  sub: 'ماوس، کیبورد، هدست و لوازم جانبی گیمینگ',
  theme: 'purple',
  hero: 'all',
  tg: 'Amir_pixerr',
  rb: 'Amir_pixerr',
  ig: '',
  phone: '',
  wa: '',
  card: '',
  cardOwner: '',
  ship: 0,
  freeOver: 0,
  low: 3,
  about: 'پیکسرشاپ فروشگاه تجهیزات گیمینگ است. محصولات را انتخاب کنید و سفارش خود را ثبت کنید.',
  faq: 'سفارش چطور ثبت می‌شود؟|محصول را به سبد اضافه کنید، اطلاعات تحویل را وارد کنید و سفارش را ثبت کنید. متن سفارش برای فروشگاه در تلگرام یا روبیکا ارسال می‌شود.\nپرداخت چطور انجام می‌شود؟|روش پرداخت هنگام ثبت سفارش انتخاب می‌شود و جزئیات آن در پیام‌رسان هماهنگ می‌شود.',
  shipInfo: '',
  ann: '',
  layout: null,
  custom: [],
  menu: null,
  camp: null,
};

function tsToMs(val: unknown): number {
  if (!val) return Date.now();
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number') return val;
  if (typeof val === 'object' && val !== null && 'seconds' in val) {
    return Number((val as { seconds: number }).seconds) * 1000;
  }
  return Date.now();
}

function mapProduct(id: string, raw: Record<string, unknown>): Product {
  const price = Math.max(0, Math.round(Number(raw.price ?? 0)));
  const oldPrice = Math.max(0, Math.round(Number(raw.oldPrice ?? 0)));
  const originalPrice = Math.max(0, Math.round(Number(raw.originalPrice ?? (oldPrice > price ? oldPrice : price))));
  return {
    id,
    legacyId: typeof raw.legacyId === 'number' ? raw.legacyId : undefined,
    name: String(raw.name || ''),
    cat: String(raw.cat || ''),
    icon: String(raw.icon || '🎮'),
    desc: String(raw.desc || ''),
    price,
    originalPrice,
    oldPrice,
    saleEnd: Math.round(Number(raw.saleEnd || 0)),
    stock: Math.max(0, Math.round(Number(raw.stock || 0))),
    imgs: Array.isArray(raw.imgs) ? raw.imgs.map(String).slice(0, 4) : [],
    video: String(raw.video || ''),
    vars: Array.isArray(raw.vars) ? raw.vars.map(String).slice(0, 20) : [],
    model: (raw.model as Product['model']) || 'auto',
    tag: String(raw.tag || ''),
    specs: String(raw.specs || ''),
    hidden: Boolean(raw.hidden),
    ratingAvg: typeof raw.ratingAvg === 'number' ? raw.ratingAvg : undefined,
    reviewCount: typeof raw.reviewCount === 'number' ? raw.reviewCount : undefined,
    createdAtMs: tsToMs(raw.createdAt),
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };
}

function mapSettings(raw: Record<string, unknown> | undefined): StoreSettings {
  if (!raw) return { ...DEFAULT_SETTINGS };
  return {
    name: String(raw.name || DEFAULT_SETTINGS.name).slice(0, 80),
    title: String(raw.title ?? DEFAULT_SETTINGS.title).slice(0, 120),
    sub: String(raw.sub ?? DEFAULT_SETTINGS.sub).slice(0, 240),
    theme: (['purple', 'red', 'green', 'pink'].includes(String(raw.theme)) ? raw.theme : 'purple') as StoreSettings['theme'],
    hero: (['all', 'headset', 'logo'].includes(String(raw.hero)) ? raw.hero : 'all') as StoreSettings['hero'],
    tg: String(raw.tg || DEFAULT_SETTINGS.tg).slice(0, 80),
    rb: String(raw.rb ?? DEFAULT_SETTINGS.rb).slice(0, 80),
    ig: String(raw.ig || '').slice(0, 200),
    phone: String(raw.phone || '').slice(0, 30),
    wa: String(raw.wa || '').slice(0, 30),
    card: String(raw.card || '').slice(0, 40),
    cardOwner: String(raw.cardOwner || '').slice(0, 80),
    ship: Math.max(0, Math.round(Number(raw.ship || 0))),
    freeOver: Math.max(0, Math.round(Number(raw.freeOver || 0))),
    low: Math.max(0, Math.round(Number(raw.low ?? 3))),
    about: String(raw.about ?? DEFAULT_SETTINGS.about).slice(0, 3000),
    faq: String(raw.faq ?? DEFAULT_SETTINGS.faq).slice(0, 6000),
    shipInfo: String(raw.shipInfo || '').slice(0, 3000),
    ann: String(raw.ann || '').slice(0, 1000),
    layout: Array.isArray(raw.layout) ? (raw.layout as LayoutItem[]) : null,
    custom: Array.isArray(raw.custom) ? (raw.custom as CustomSection[]) : [],
    menu: Array.isArray(raw.menu) ? (raw.menu as MenuItem[]) : null,
    camp: raw.camp && typeof raw.camp === 'object' ? (raw.camp as CampaignConfig) : null,
  };
}

function mapOrder(id: string, raw: Record<string, unknown>): Order {
  return {
    id,
    code: String(raw.code || id),
    customerId: String(raw.customerId || ''),
    customerName: String(raw.customerName || ''),
    phone: String(raw.phone || ''),
    address: String(raw.address || ''),
    note: String(raw.note || ''),
    items: Array.isArray(raw.items) ? (raw.items as OrderItem[]) : [],
    itemQuantities: (raw.itemQuantities as Record<string, number>) || {},
    subtotal: Math.round(Number(raw.subtotal || 0)),
    discount: Math.round(Number(raw.discount || 0)),
    couponCode: String(raw.couponCode || ''),
    shippingFee: Math.round(Number(raw.shippingFee || 0)),
    finalAmount: Math.round(Number(raw.finalAmount || 0)),
    paymentMethod: raw.paymentMethod === 'card' ? 'card' : 'tg',
    status: (['new', 'confirmed', 'shipped', 'delivered', 'canceled'].includes(String(raw.status))
      ? raw.status
      : 'new') as OrderStatus,
    restocked: Boolean(raw.restocked),
    dateFa: String(raw.dateFa || new Date(tsToMs(raw.createdAt)).toLocaleString('fa-IR')),
    migratedFromLocal: Boolean(raw.migratedFromLocal),
    ts: tsToMs(raw.createdAt),
  };
}

// ==================== Real-time Subscriptions ====================

export function subscribeSettings(onData: (settings: StoreSettings) => void): () => void {
  const path = 'settings/store';
  return onSnapshot(
    doc(db, 'settings', 'store'),
    (snap) => {
      onData(mapSettings(snap.exists() ? (snap.data() as Record<string, unknown>) : undefined));
    },
    (err) => handleFirestoreError(err, OperationType.GET, path)
  );
}

export function subscribeProducts(
  isAdmin: boolean,
  onData: (products: Product[]) => void
): () => void {
  const path = 'products';
  const q = isAdmin
    ? query(collection(db, path), limit(250))
    : query(collection(db, path), where('hidden', '==', false), limit(250));

  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => mapProduct(d.id, d.data() as Record<string, unknown>));
      onData(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export function subscribeProductReviews(
  productId: string,
  onData: (reviews: ProductReview[]) => void
): () => void {
  const path = `products/${productId}/reviews`;
  const q = query(collection(db, path), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => {
          const data = d.data() as Record<string, unknown>;
          return {
            id: d.id,
            uid: String(data.uid || ''),
            n: String(data.n || 'مشتری'),
            r: Math.max(1, Math.min(5, Math.round(Number(data.r || 5)))),
            t: String(data.t || ''),
            createdAtMs: tsToMs(data.createdAt),
          };
        })
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
      onData(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export function subscribeUserProfile(
  uid: string,
  onData: (profile: UserProfile | null) => void
): () => void {
  const path = `users/${uid}`;
  return onSnapshot(
    doc(db, 'users', uid),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const d = snap.data() as Record<string, unknown>;
      onData({
        uid,
        name: String(d.name || ''),
        phone: String(d.phone || ''),
        email: String(d.email || ''),
        addr: String(d.addr || ''),
        cart: Array.isArray(d.cart) ? (d.cart as CartItem[]) : [],
        wish: Array.isArray(d.wish) ? d.wish.map(String) : [],
        recent: Array.isArray(d.recent) ? d.recent.map(String) : [],
        createdAtMs: tsToMs(d.createdAt),
      });
    },
    (err) => handleFirestoreError(err, OperationType.GET, path)
  );
}

export function subscribeUserOrders(uid: string, onData: (orders: Order[]) => void): () => void {
  const path = 'orders';
  const q = query(collection(db, path), where('customerId', '==', uid), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => mapOrder(d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => b.ts - a.ts);
      onData(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export function subscribeAllOrders(onData: (orders: Order[]) => void): () => void {
  const path = 'orders';
  const q = query(collection(db, path), limit(300));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => mapOrder(d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => b.ts - a.ts);
      onData(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export function subscribeCoupons(onData: (coupons: Coupon[]) => void): () => void {
  const path = 'coupons';
  const q = query(collection(db, path), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => {
        const data = d.data() as Record<string, unknown>;
        return {
          id: d.id,
          code: String(data.code || d.id),
          type: data.type === 'fixed' ? ('fixed' as const) : ('percent' as const),
          val: Math.round(Number(data.val || 0)),
          on: data.on !== false,
        };
      });
      onData(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export function subscribeAdmins(onData: (admins: AdminUser[]) => void): () => void {
  const path = 'admins';
  const q = query(collection(db, path), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => {
        const data = d.data() as Record<string, unknown>;
        return {
          uid: String(data.uid || d.id),
          email: String(data.email || ''),
          name: String(data.name || 'مدیر'),
          role: data.role === 'superadmin' ? ('superadmin' as const) : ('admin' as const),
          addedBy: String(data.addedBy || ''),
          createdAtMs: tsToMs(data.createdAt),
        };
      });
      onData(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export function subscribeAllUsers(onData: (users: UserProfile[]) => void): () => void {
  const path = 'users';
  const q = query(collection(db, path), limit(200));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => {
        const data = d.data() as Record<string, unknown>;
        return {
          uid: d.id,
          name: String(data.name || ''),
          phone: String(data.phone || ''),
          email: String(data.email || ''),
          addr: String(data.addr || ''),
          cart: Array.isArray(data.cart) ? (data.cart as CartItem[]) : [],
          wish: Array.isArray(data.wish) ? data.wish.map(String) : [],
          recent: Array.isArray(data.recent) ? data.recent.map(String) : [],
          createdAtMs: tsToMs(data.createdAt),
        };
      });
      onData(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export function subscribeNotifications(
  uid: string,
  isAdmin: boolean,
  onData: (items: AppNotification[]) => void
): () => void {
  const path = 'notifications';
  if (isAdmin) {
    return onSnapshot(
      query(collection(db, path), limit(100)),
      (snap) => {
        const list = snap.docs
          .map((d) => {
            const data = d.data() as Record<string, unknown>;
            return {
              id: d.id,
              targetUid: String(data.targetUid || 'all'),
              title: String(data.title || ''),
              message: String(data.message || ''),
              type: (data.type as AppNotification['type']) || 'system',
              orderId: data.orderId ? String(data.orderId) : undefined,
              read: Boolean(data.read),
              createdAtMs: tsToMs(data.createdAt),
            };
          })
          .sort((a, b) => b.createdAtMs - a.createdAtMs);
        onData(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, path)
    );
  }

  let userDocs: AppNotification[] = [];
  let globalDocs: AppNotification[] = [];
  const emit = () => {
    const merged = [...userDocs, ...globalDocs].sort((a, b) => b.createdAtMs - a.createdAtMs);
    onData(merged);
  };

  const unsub1 = onSnapshot(
    query(collection(db, path), where('targetUid', '==', uid), limit(50)),
    (snap) => {
      userDocs = snap.docs.map((d) => {
        const data = d.data() as Record<string, unknown>;
        return {
          id: d.id,
          targetUid: String(data.targetUid || uid),
          title: String(data.title || ''),
          message: String(data.message || ''),
          type: (data.type as AppNotification['type']) || 'order',
          orderId: data.orderId ? String(data.orderId) : undefined,
          read: Boolean(data.read),
          createdAtMs: tsToMs(data.createdAt),
        };
      });
      emit();
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );

  const unsub2 = onSnapshot(
    query(collection(db, path), where('targetUid', '==', 'all'), limit(30)),
    (snap) => {
      globalDocs = snap.docs.map((d) => {
        const data = d.data() as Record<string, unknown>;
        return {
          id: d.id,
          targetUid: 'all',
          title: String(data.title || ''),
          message: String(data.message || ''),
          type: (data.type as AppNotification['type']) || 'promo',
          read: Boolean(data.read),
          createdAtMs: tsToMs(data.createdAt),
        };
      });
      emit();
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );

  return () => {
    unsub1();
    unsub2();
  };
}

// ==================== Mutations & Transactions ====================

export async function saveStoreSettings(settings: StoreSettings): Promise<void> {
  const path = 'settings/store';
  const payload = {
    name: String(settings.name || 'PIXERSHOP').slice(0, 80),
    title: String(settings.title || '').slice(0, 120),
    sub: String(settings.sub || '').slice(0, 240),
    theme: settings.theme,
    hero: settings.hero || 'all',
    tg: String(settings.tg || '').slice(0, 80),
    rb: String(settings.rb || '').slice(0, 80),
    ig: String(settings.ig || '').slice(0, 200),
    phone: String(settings.phone || '').slice(0, 30),
    wa: String(settings.wa || '').slice(0, 30),
    card: String(settings.card || '').slice(0, 40),
    cardOwner: String(settings.cardOwner || '').slice(0, 80),
    ship: Math.max(0, Math.round(Number(settings.ship || 0))),
    freeOver: Math.max(0, Math.round(Number(settings.freeOver || 0))),
    low: Math.max(0, Math.round(Number(settings.low ?? 3))),
    about: String(settings.about || '').slice(0, 3000),
    faq: String(settings.faq || '').slice(0, 6000),
    shipInfo: String(settings.shipInfo || '').slice(0, 3000),
    ann: String(settings.ann || '').slice(0, 1000),
    layout: settings.layout,
    custom: Array.isArray(settings.custom) ? settings.custom.slice(0, 20) : [],
    menu: settings.menu,
    camp: settings.camp,
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'settings', 'store'), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function saveProduct(
  data: Omit<Product, 'id' | 'createdAtMs'>,
  existingId?: string
): Promise<string> {
  const id = existingId || `prod_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const path = `products/${id}`;
  const price = Math.max(0, Math.round(Number(data.price)));
  const oldPrice = Math.max(0, Math.round(Number(data.oldPrice || 0)));
  const originalPrice = Math.max(price, oldPrice, Math.round(Number(data.originalPrice || price)));

  const cleanImgs = (data.imgs || [])
    .filter((u) => u && !u.startsWith('data:'))
    .slice(0, 4);

  const payload: Record<string, unknown> = {
    name: String(data.name).slice(0, 160),
    cat: String(data.cat || '').slice(0, 80),
    icon: String(data.icon || '🎮').slice(0, 16),
    desc: String(data.desc || '').slice(0, 2000),
    price,
    originalPrice,
    oldPrice,
    saleEnd: Math.max(0, Math.round(Number(data.saleEnd || 0))),
    stock: Math.max(0, Math.round(Number(data.stock))),
    imgs: cleanImgs,
    video: String(data.video || '').slice(0, 1000),
    vars: (data.vars || []).map((v) => String(v).slice(0, 60)).slice(0, 20),
    model: data.model || 'auto',
    tag: String(data.tag || '').slice(0, 30),
    specs: String(data.specs || '').slice(0, 3000),
    hidden: Boolean(data.hidden),
    updatedAt: serverTimestamp(),
  };
  if (typeof data.legacyId === 'number') {
    payload.legacyId = Math.round(data.legacyId);
  }

  try {
    if (existingId) {
      await updateDoc(doc(db, 'products', id), payload);
    } else {
      payload.createdAt = serverTimestamp();
      await setDoc(doc(db, 'products', id), payload);
    }
    return id;
  } catch (err) {
    handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function toggleProductVisibility(product: Product): Promise<void> {
  const path = `products/${product.id}`;
  try {
    await updateDoc(doc(db, 'products', product.id), {
      hidden: !product.hidden,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteProduct(product: Product): Promise<void> {
  const path = `products/${product.id}`;
  try {
    await deleteDoc(doc(db, 'products', product.id));
    await Promise.all([
      ...product.imgs.map((url) => deleteStorageByUrl(url)),
      product.video ? deleteStorageByUrl(product.video) : Promise.resolve(),
    ]);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function applyBulkDiscount(
  products: Product[],
  category: string,
  discountPercent: number | null
): Promise<number> {
  const targets = products.filter((p) => !category || p.cat === category);
  if (!targets.length) return 0;

  try {
    const batch = writeBatch(db);
    const now = Date.now();
    for (const p of targets) {
      const ref = doc(db, 'products', p.id);
      if (discountPercent !== null) {
        const base = Math.max(p.price, p.oldPrice || 0, p.originalPrice || 0);
        const newPrice = Math.max(1000, Math.round((base * (100 - discountPercent)) / 100 / 1000) * 1000);
        batch.update(ref, {
          originalPrice: base,
          oldPrice: base,
          price: newPrice,
          saleEnd: p.saleEnd && p.saleEnd <= now ? 0 : p.saleEnd,
          updatedAt: serverTimestamp(),
        });
      } else {
        const restored = Math.max(p.price, p.oldPrice || 0, p.originalPrice || 0);
        batch.update(ref, {
          price: restored,
          originalPrice: restored,
          oldPrice: 0,
          saleEnd: 0,
          updatedAt: serverTimestamp(),
        });
      }
    }
    await batch.commit();
    return targets.length;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, 'products');
  }
}

export function activeProductPrice(p: Product): number {
  if (p.saleEnd && p.saleEnd <= Date.now() && p.oldPrice > p.price) {
    return p.oldPrice;
  }
  return p.price;
}

export function shownOldProductPrice(p: Product): number {
  if (p.saleEnd) {
    return p.saleEnd > Date.now() && p.oldPrice > p.price ? p.oldPrice : 0;
  }
  return p.oldPrice > p.price ? p.oldPrice : 0;
}

export async function validateCouponCode(rawCode: string): Promise<Coupon | null> {
  const clean = rawCode.trim();
  if (!clean) return null;
  const docId = clean.toUpperCase();
  const path = `coupons/${docId}`;
  try {
    const snap = await getDoc(doc(db, 'coupons', docId));
    if (!snap.exists()) return null;
    const data = snap.data() as Record<string, unknown>;
    if (data.on === false) return null;
    return {
      id: snap.id,
      code: String(data.code || snap.id),
      type: data.type === 'fixed' ? 'fixed' : 'percent',
      val: Math.round(Number(data.val || 0)),
      on: true,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function saveCoupon(code: string, type: 'percent' | 'fixed', val: number): Promise<void> {
  const clean = code.replace(/\s/g, '').toUpperCase();
  const path = `coupons/${clean}`;
  try {
    await setDoc(doc(db, 'coupons', clean), {
      code: clean,
      type,
      val: Math.round(val),
      on: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function toggleCoupon(coupon: Coupon): Promise<void> {
  const path = `coupons/${coupon.id}`;
  try {
    await updateDoc(doc(db, 'coupons', coupon.id), {
      on: !coupon.on,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteCoupon(couponId: string): Promise<void> {
  const path = `coupons/${couponId}`;
  try {
    await deleteDoc(doc(db, 'coupons', couponId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export interface PlaceOrderInput {
  orderId: string; // Idempotent unique key per checkout attempt
  customerName: string;
  phone: string;
  address: string;
  note: string;
  paymentMethod: 'tg' | 'card';
  couponCode: string;
  cart: CartItem[];
  settings: StoreSettings;
}

export async function createOrderTransaction(input: PlaceOrderInput): Promise<Order> {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('برای ثبت سفارش ابتدا وارد حساب کاربری شوید');
  }

  const orderDocId = input.orderId;
  const orderRef = doc(db, 'orders', orderDocId);
  const path = `orders/${orderDocId}`;

  // Aggregate quantities per productId so each product doc is read/updated once
  const qtyByProduct: Record<string, number> = {};
  for (const line of input.cart) {
    if (line.q > 0) {
      qtyByProduct[line.id] = (qtyByProduct[line.id] || 0) + Math.round(line.q);
    }
  }
  const productIds = Object.keys(qtyByProduct);
  if (!productIds.length) {
    throw new Error('سبد خرید خالی است');
  }

  try {
    const createdOrder = await runTransaction(db, async (tx) => {
      // Prevent duplicate order submission using idempotent orderId
      const existingOrder = await tx.get(orderRef);
      if (existingOrder.exists()) {
        return mapOrder(existingOrder.id, existingOrder.data() as Record<string, unknown>);
      }

      // Read all referenced products atomically inside transaction
      const productDocs: Record<string, Product> = {};
      for (const pid of productIds) {
        const pSnap = await tx.get(doc(db, 'products', pid));
        if (!pSnap.exists()) {
          throw new Error('یکی از محصولات سبد خرید دیگر در فروشگاه موجود نیست');
        }
        const prod = mapProduct(pSnap.id, pSnap.data() as Record<string, unknown>);
        if (prod.hidden) {
          throw new Error(`محصول «${prod.name}» در حال حاضر غیرفعال است`);
        }
        if (prod.stock < qtyByProduct[pid]) {
          throw new Error(`موجودی «${prod.name}» کافی نیست (موجودی فعلی: ${prod.stock})`);
        }
        productDocs[pid] = prod;
      }

      // Read optional coupon inside transaction
      let appliedCoupon: Coupon | null = null;
      if (input.couponCode.trim()) {
        const cSnap = await tx.get(doc(db, 'coupons', input.couponCode.trim().toUpperCase()));
        if (cSnap.exists()) {
          const cd = cSnap.data() as Record<string, unknown>;
          if (cd.on !== false) {
            appliedCoupon = {
              id: cSnap.id,
              code: String(cd.code || cSnap.id),
              type: cd.type === 'fixed' ? 'fixed' : 'percent',
              val: Math.round(Number(cd.val || 0)),
              on: true,
            };
          }
        }
      }

      // Calculate canonical totals from Firestore documents
      let subtotal = 0;
      const items: OrderItem[] = input.cart.map((line) => {
        const prod = productDocs[line.id];
        const unitPrice = activeProductPrice(prod);
        const qty = Math.round(line.q);
        subtotal += unitPrice * qty;
        return {
          id: prod.id,
          name: prod.name,
          v: line.v || '',
          price: unitPrice,
          qty,
        };
      });

      let discount = 0;
      if (appliedCoupon) {
        discount =
          appliedCoupon.type === 'percent'
            ? Math.round((subtotal * Math.min(appliedCoupon.val, 100)) / 100)
            : Math.min(appliedCoupon.val, subtotal);
      }

      const afterDisc = subtotal - discount;
      const shippingFee =
        input.settings.ship > 0 && !(input.settings.freeOver > 0 && afterDisc >= input.settings.freeOver)
          ? input.settings.ship
          : 0;
      const finalAmount = afterDisc + shippingFee;
      const code = `PS${String(Date.now()).slice(-6)}`;
      const dateFa = new Date().toLocaleString('fa-IR');

      const orderPayload = {
        code,
        customerId: uid,
        customerName: input.customerName.slice(0, 80),
        phone: input.phone.slice(0, 15),
        address: input.address.slice(0, 500),
        note: input.note.slice(0, 400),
        items,
        itemQuantities: qtyByProduct,
        subtotal,
        discount,
        couponCode: discount > 0 && appliedCoupon ? appliedCoupon.code : '',
        shippingFee,
        finalAmount,
        paymentMethod: input.paymentMethod,
        status: 'new' as const,
        restocked: false,
        dateFa,
        migratedFromLocal: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      // Decrement inventory atomically for each product
      for (const pid of productIds) {
        const prod = productDocs[pid];
        tx.update(doc(db, 'products', pid), {
          stock: prod.stock - qtyByProduct[pid],
          lastOrderId: orderDocId,
          updatedAt: serverTimestamp(),
        });
      }

      tx.set(orderRef, orderPayload);

      return {
        id: orderDocId,
        ...orderPayload,
        ts: Date.now(),
      } as Order;
    });

    // Clear user's cloud cart and save latest shipping address
    await upsertUserProfile(uid, {
      name: input.customerName,
      phone: input.phone,
      addr: input.address,
      cart: [],
    });

    return createdOrder;
  } catch (err) {
    if (err instanceof Error && (err.message.includes('موجودی') || err.message.includes('سبد') || err.message.includes('محصول'))) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function updateOrderStatusTransaction(
  orderId: string,
  newStatus: OrderStatus,
  statusLabel: string
): Promise<void> {
  const orderRef = doc(db, 'orders', orderId);
  const path = `orders/${orderId}`;

  try {
    let customerUid = '';
    let orderCode = '';

    await runTransaction(db, async (tx) => {
      const snap = await tx.get(orderRef);
      if (!snap.exists()) {
        throw new Error('سفارش پیدا نشد');
      }
      const order = mapOrder(snap.id, snap.data() as Record<string, unknown>);
      customerUid = order.customerId;
      orderCode = order.code;

      let restocked = order.restocked;
      if (newStatus === 'canceled' && order.status !== 'canceled' && !order.restocked) {
        for (const [pid, qty] of Object.entries(order.itemQuantities || {})) {
          const pRef = doc(db, 'products', pid);
          const pSnap = await tx.get(pRef);
          if (pSnap.exists()) {
            const curStock = Math.round(Number(pSnap.data().stock || 0));
            tx.update(pRef, {
              stock: curStock + Math.round(Number(qty || 0)),
              updatedAt: serverTimestamp(),
            });
          }
        }
        restocked = true;
      }

      tx.update(orderRef, {
        status: newStatus,
        restocked,
        updatedAt: serverTimestamp(),
      });
    });

    if (customerUid && customerUid !== 'legacy_migrated') {
      const notifId = `notif_${orderId}_${Date.now()}`;
      await setDoc(doc(db, 'notifications', notifId), {
        targetUid: customerUid,
        title: `به‌روزرسانی سفارش ${orderCode}`,
        message: `وضعیت سفارش شما به «${statusLabel}» تغییر یافت.`,
        type: 'order',
        orderId,
        read: false,
        createdAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteOrder(orderId: string): Promise<void> {
  const path = `orders/${orderId}`;
  try {
    await deleteDoc(doc(db, 'orders', orderId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function upsertUserProfile(
  uid: string,
  patch: Partial<Omit<UserProfile, 'uid' | 'createdAtMs'>>
): Promise<void> {
  const path = `users/${uid}`;
  const userRef = doc(db, 'users', uid);

  try {
    const snap = await getDoc(userRef);
    const payload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (patch.name !== undefined) payload.name = String(patch.name).slice(0, 80);
    if (patch.phone !== undefined) payload.phone = String(patch.phone).slice(0, 20);
    if (patch.email !== undefined) payload.email = String(patch.email).slice(0, 160);
    if (patch.addr !== undefined) payload.addr = String(patch.addr).slice(0, 500);
    if (patch.cart !== undefined) payload.cart = patch.cart.slice(0, 50);
    if (patch.wish !== undefined) payload.wish = patch.wish.slice(0, 100);
    if (patch.recent !== undefined) payload.recent = patch.recent.slice(0, 20);

    if (snap.exists()) {
      await updateDoc(userRef, payload);
    } else {
      await setDoc(userRef, {
        uid,
        name: String(patch.name || '').slice(0, 80),
        phone: String(patch.phone || '').slice(0, 20),
        email: String(patch.email || '').slice(0, 160),
        addr: String(patch.addr || '').slice(0, 500),
        cart: patch.cart ? patch.cart.slice(0, 50) : [],
        wish: patch.wish ? patch.wish.slice(0, 100) : [],
        recent: patch.recent ? patch.recent.slice(0, 20) : [],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function addProductReview(
  productId: string,
  review: { name: string; rating: number; text: string }
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('برای ثبت نظر ابتدا وارد حساب کاربری شوید');
  }
  const revId = `rev_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const path = `products/${productId}/reviews/${revId}`;
  try {
    await setDoc(doc(db, 'products', productId, 'reviews', revId), {
      uid,
      n: String(review.name || 'مشتری').slice(0, 60),
      r: Math.max(1, Math.min(5, Math.round(review.rating))),
      t: String(review.text || '').slice(0, 500),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteProductReview(productId: string, reviewId: string): Promise<void> {
  const path = `products/${productId}/reviews/${reviewId}`;
  try {
    await deleteDoc(doc(db, 'products', productId, 'reviews', reviewId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function addAdminRecord(admin: {
  uid: string;
  name: string;
  email?: string;
  role?: 'admin' | 'superadmin';
}): Promise<void> {
  const cleanUid = admin.uid.trim();
  const path = `admins/${cleanUid}`;
  try {
    await setDoc(doc(db, 'admins', cleanUid), {
      uid: cleanUid,
      name: String(admin.name || 'مدیر').slice(0, 80),
      email: String(admin.email || '').slice(0, 160),
      role: admin.role || 'admin',
      addedBy: auth.currentUser?.uid || '',
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function removeAdminRecord(uid: string): Promise<void> {
  const path = `admins/${uid}`;
  try {
    await deleteDoc(doc(db, 'admins', uid));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function sendBroadcastNotification(title: string, message: string): Promise<void> {
  const id = `bc_${Date.now()}`;
  const path = `notifications/${id}`;
  try {
    await setDoc(doc(db, 'notifications', id), {
      targetUid: 'all',
      title: title.slice(0, 120),
      message: message.slice(0, 500),
      type: 'promo',
      read: false,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function markNotificationRead(notifId: string): Promise<void> {
  const path = `notifications/${notifId}`;
  try {
    await updateDoc(doc(db, 'notifications', notifId), { read: true });
  } catch {
    // Ignore for broadcast notifications where non-admin cannot mutate shared doc
  }
}

export async function fetchAllProductsOnce(): Promise<Product[]> {
  try {
    const snap = await getDocs(query(collection(db, 'products'), limit(250)));
    return snap.docs.map((d) => mapProduct(d.id, d.data() as Record<string, unknown>));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'products');
  }
}
