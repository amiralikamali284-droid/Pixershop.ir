import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { db } from './config';
import { handleFirestoreError, OperationType } from './errors';
import {
  DEFAULT_SETTINGS,
  Product,
  StoreSettings,
  saveCoupon,
  saveProduct,
  saveStoreSettings,
  upsertUserProfile,
} from './store';
import { uploadDataUrlImage } from './storage';

export interface LegacyInspection {
  hasProducts: boolean;
  productsCount: number;
  hasSettings: boolean;
  hasOrders: boolean;
  ordersCount: number;
  hasLegacyUsers: boolean;
  hasCartOrWish: boolean;
  alreadyMigrated: boolean;
}

const MIGRATION_FLAG_KEY = 'ps_cloud_migrated_v1';

function readLocalJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function inspectLegacyLocalStorage(): LegacyInspection {
  const products = readLocalJson<unknown[]>('ps_products', []);
  const settings = readLocalJson<Record<string, unknown> | null>('ps_settings', null);
  const orders = readLocalJson<unknown[]>('ps_orders', []);
  const users = readLocalJson<Record<string, unknown>>('ps_users', {});
  const cart = readLocalJson<unknown[]>('ps_cart', []);
  const wish = readLocalJson<unknown[]>('ps_wish', []);

  return {
    hasProducts: Array.isArray(products) && products.length > 0,
    productsCount: Array.isArray(products) ? products.length : 0,
    hasSettings: Boolean(settings && typeof settings === 'object' && Object.keys(settings).length > 0),
    hasOrders: Array.isArray(orders) && orders.length > 0,
    ordersCount: Array.isArray(orders) ? orders.length : 0,
    hasLegacyUsers: Boolean(users && typeof users === 'object' && Object.keys(users).length > 0),
    hasCartOrWish:
      (Array.isArray(cart) && cart.length > 0) || (Array.isArray(wish) && wish.length > 0),
    alreadyMigrated: Boolean(localStorage.getItem(MIGRATION_FLAG_KEY)),
  };
}

/**
 * Safely migrates products, settings, and discount codes from legacy localStorage to Firebase.
 * - NEVER deletes or overwrites original localStorage keys.
 * - NEVER migrates legacy password hashes (admins.s/h or users.pw).
 * - Converts any Base64 data:image URLs into Firebase Storage files so Firestore never stores Base64.
 */
export async function migrateAdminLegacyData(
  onProgress?: (msg: string) => void
): Promise<{ productsMigrated: number; couponsMigrated: number; settingsMigrated: boolean }> {
  const legacyProducts = readLocalJson<Array<Record<string, unknown>>>('ps_products', []);
  const legacySettings = readLocalJson<Record<string, unknown> | null>('ps_settings', null);

  let productsMigrated = 0;
  let couponsMigrated = 0;
  let settingsMigrated = false;

  if (Array.isArray(legacyProducts) && legacyProducts.length > 0) {
    for (let i = 0; i < legacyProducts.length; i++) {
      const lp = legacyProducts[i];
      const legacyId = Number(lp.id || Date.now() + i);
      const docId = `prod_${legacyId}`;
      onProgress?.(`در حال انتقال محصول ${i + 1} از ${legacyProducts.length}...`);

      const rawImgs = Array.isArray(lp.imgs)
        ? lp.imgs.map(String)
        : lp.img
        ? [String(lp.img)]
        : [];
      const uploadedImgs: string[] = [];
      for (let idx = 0; idx < Math.min(4, rawImgs.length); idx++) {
        const u = rawImgs[idx];
        if (u.startsWith('data:image/')) {
          try {
            const url = await uploadDataUrlImage(docId, u, idx);
            uploadedImgs.push(url);
          } catch {
            // Skip broken Base64 image safely
          }
        } else if (u.startsWith('http://') || u.startsWith('https://')) {
          uploadedImgs.push(u);
        }
      }

      const price = Math.max(0, Math.round(Number(lp.price || 0)));
      const oldPrice = Math.max(0, Math.round(Number(lp.oldPrice || 0)));

      await saveProduct(
        {
          legacyId,
          name: String(lp.name || 'محصول'),
          cat: String(lp.cat || ''),
          icon: String(lp.icon || '🎮'),
          desc: String(lp.desc || ''),
          price,
          originalPrice: Math.max(price, oldPrice),
          oldPrice,
          saleEnd: Math.round(Number(lp.saleEnd || 0)),
          stock: Math.max(0, Math.round(Number(lp.stock || 0))),
          imgs: uploadedImgs,
          video:
            typeof lp.video === 'string' && lp.video.startsWith('https://') ? lp.video : '',
          vars: Array.isArray(lp.vars) ? lp.vars.map(String) : [],
          model: (lp.model as Product['model']) || 'auto',
          tag: String(lp.tag || ''),
          specs: String(lp.specs || ''),
          hidden: Boolean(lp.hidden),
        },
        docId
      );

      // Migrate legacy reviews into subcollection if present
      if (Array.isArray(lp.reviews)) {
        for (let rIdx = 0; rIdx < lp.reviews.length; rIdx++) {
          const rv = lp.reviews[rIdx] as Record<string, unknown>;
          const revId = `leg_rev_${legacyId}_${rIdx}`;
          try {
            await setDoc(doc(db, 'products', docId, 'reviews', revId), {
              uid: 'legacy_migrated',
              n: String(rv.n || 'مشتری').slice(0, 60),
              r: Math.max(1, Math.min(5, Math.round(Number(rv.r || 5)))),
              t: String(rv.t || '').slice(0, 500) || 'عالی',
              createdAt: serverTimestamp(),
            });
          } catch (err) {
            handleFirestoreError(err, OperationType.CREATE, `products/${docId}/reviews/${revId}`);
          }
        }
      }

      productsMigrated++;
    }
  }

  if (legacySettings && typeof legacySettings === 'object') {
    onProgress?.('در حال انتقال تنظیمات فروشگاه و کدهای تخفیف...');
    const cleanSettings: StoreSettings = {
      ...DEFAULT_SETTINGS,
      name: String(legacySettings.name || DEFAULT_SETTINGS.name),
      title: String(legacySettings.title ?? DEFAULT_SETTINGS.title),
      sub: String(legacySettings.sub ?? DEFAULT_SETTINGS.sub),
      theme: (['purple', 'red', 'green', 'pink'].includes(String(legacySettings.theme))
        ? legacySettings.theme
        : 'purple') as StoreSettings['theme'],
      hero: (['all', 'headset', 'logo'].includes(String(legacySettings.hero))
        ? legacySettings.hero
        : 'all') as StoreSettings['hero'],
      tg: String(legacySettings.tg || DEFAULT_SETTINGS.tg),
      rb: String(legacySettings.rb ?? DEFAULT_SETTINGS.rb),
      ig: String(legacySettings.ig || ''),
      phone: String(legacySettings.phone || ''),
      wa: String(legacySettings.wa || ''),
      card: String(legacySettings.card || ''),
      cardOwner: String(legacySettings.cardOwner || ''),
      ship: Math.max(0, Math.round(Number(legacySettings.ship || 0))),
      freeOver: Math.max(0, Math.round(Number(legacySettings.freeOver || 0))),
      low: Math.max(0, Math.round(Number(legacySettings.low ?? 3))),
      about: String(legacySettings.about ?? DEFAULT_SETTINGS.about),
      faq: String(legacySettings.faq ?? DEFAULT_SETTINGS.faq),
      shipInfo: String(legacySettings.shipInfo || ''),
      ann: String(legacySettings.ann || ''),
      layout: Array.isArray(legacySettings.layout) ? legacySettings.layout : null,
      custom: Array.isArray(legacySettings.custom) ? legacySettings.custom : [],
      menu: Array.isArray(legacySettings.menu) ? legacySettings.menu : null,
      camp:
        legacySettings.camp && typeof legacySettings.camp === 'object'
          ? (legacySettings.camp as StoreSettings['camp'])
          : null,
    };
    await saveStoreSettings(cleanSettings);
    settingsMigrated = true;

    if (Array.isArray(legacySettings.codes)) {
      for (const c of legacySettings.codes as Array<Record<string, unknown>>) {
        if (c && c.code && Number(c.val) > 0) {
          await saveCoupon(
            String(c.code),
            c.type === 'fixed' ? 'fixed' : 'percent',
            Math.round(Number(c.val))
          );
          couponsMigrated++;
        }
      }
    }
  }

  localStorage.setItem(MIGRATION_FLAG_KEY, String(Date.now()));
  return { productsMigrated, couponsMigrated, settingsMigrated };
}

/**
 * Safely merges a visitor's local cart/wishlist into their Firebase user profile upon login,
 * without removing localStorage backup keys.
 */
export async function syncLocalVisitorStateToCloudUser(
  uid: string,
  cloudCart: Array<{ id: string; v: string; q: number }>,
  cloudWish: string[]
): Promise<void> {
  const localCart = readLocalJson<Array<{ id: string | number; v?: string; q: number }>>('ps_cart', []);
  const localWish = readLocalJson<Array<string | number>>('ps_wish', []);
  const mergedFlag = `ps_user_synced_${uid}`;
  if (localStorage.getItem(mergedFlag)) return;

  const nextCart = [...cloudCart];
  for (const lc of localCart) {
    const pid = typeof lc.id === 'number' ? `prod_${lc.id}` : String(lc.id);
    const found = nextCart.find((c) => c.id === pid && c.v === (lc.v || ''));
    if (!found && lc.q > 0) {
      nextCart.push({ id: pid, v: lc.v || '', q: Math.round(lc.q) });
    }
  }

  const wishSet = new Set(cloudWish);
  for (const lw of localWish) {
    wishSet.add(typeof lw === 'number' ? `prod_${lw}` : String(lw));
  }

  if (nextCart.length !== cloudCart.length || wishSet.size !== cloudWish.length) {
    await upsertUserProfile(uid, {
      cart: nextCart.slice(0, 50),
      wish: Array.from(wishSet).slice(0, 100),
    });
  }
  localStorage.setItem(mergedFlag, '1');
}
