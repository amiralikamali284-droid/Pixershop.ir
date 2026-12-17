import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { onDocumentWritten } from 'firebase-functions/v2/firestore';

initializeApp();

const DATABASE_ID = 'ai-studio-4359b869-36b1-4b1e-821b-325018f8cc1d';
const BOOTSTRAP_ADMIN_EMAIL = 'amiralikamali284@gmail.com';

const adminAuth = getAuth();
const db = getFirestore(DATABASE_ID);

function assertCallerIsAdmin(authContext) {
  if (!authContext || !authContext.uid) {
    throw new HttpsError('unauthenticated', 'احراز هویت انجام نشده است.');
  }
  const token = authContext.token || {};
  const isClaimAdmin = token.admin === true;
  const isBootstrapOwner =
    typeof token.email === 'string' &&
    token.email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase() &&
    token.email_verified === true;

  if (!isClaimAdmin && !isBootstrapOwner) {
    throw new HttpsError('permission-denied', 'شما مجوز مدیریت برای تغییر سطح دسترسی ندارید.');
  }
}

/**
 * HTTPS Callable: Grant or revoke Firebase Custom Claims (`admin: true, role: 'admin'`)
 * and synchronize the `/admins/{uid}` registry document.
 */
export const setAdminClaim = onCall({ region: 'europe-west1' }, async (request) => {
  assertCallerIsAdmin(request.auth);

  const data = request.data || {};
  const targetUid = typeof data.uid === 'string' ? data.uid.trim() : '';
  const isAdmin = data.isAdmin !== false;
  const name = typeof data.name === 'string' && data.name.trim() ? data.name.trim().slice(0, 80) : 'مدیر';

  if (!targetUid || !/^[a-zA-Z0-9_-]{1,128}$/.test(targetUid)) {
    throw new HttpsError('invalid-argument', 'شناسه کاربر (UID) معتبر نیست.');
  }

  if (!isAdmin && targetUid === request.auth.uid) {
    throw new HttpsError('failed-precondition', 'نمی‌توانید دسترسی مدیریت خودتان را لغو کنید.');
  }

  const targetUser = await adminAuth.getUser(targetUid);
  const existingClaims = targetUser.customClaims || {};

  if (isAdmin) {
    await adminAuth.setCustomUserClaims(targetUid, {
      ...existingClaims,
      admin: true,
      role: 'admin',
    });
    await db.collection('admins').doc(targetUid).set(
      {
        uid: targetUid,
        name,
        email: targetUser.email || '',
        role: 'admin',
        addedBy: request.auth.uid,
        createdAt: FieldValue.serverTimestamp(),
      },
      { merge: true }
    );
  } else {
    const nextClaims = { ...existingClaims };
    delete nextClaims.admin;
    nextClaims.role = 'customer';
    await adminAuth.setCustomUserClaims(targetUid, nextClaims);
    await db.collection('admins').doc(targetUid).delete();
  }

  // Force token refresh on client devices
  await adminAuth.revokeRefreshTokens(targetUid);

  return {
    ok: true,
    uid: targetUid,
    admin: isAdmin,
  };
});

/**
 * Firestore Trigger: Automatically sync Firebase Auth Custom Claims
 * whenever an entry in `/admins/{adminId}` is created, updated, or deleted.
 */
export const syncAdminClaimOnRegistryWrite = onDocumentWritten(
  {
    document: 'admins/{adminId}',
    database: DATABASE_ID,
    region: 'europe-west1',
  },
  async (event) => {
    const adminId = event.params.adminId;
    const afterData = event.data?.after?.data();

    try {
      const targetUser = await adminAuth.getUser(adminId);
      const existingClaims = targetUser.customClaims || {};

      if (afterData) {
        await adminAuth.setCustomUserClaims(adminId, {
          ...existingClaims,
          admin: true,
          role: afterData.role === 'superadmin' ? 'superadmin' : 'admin',
        });
      } else {
        const nextClaims = { ...existingClaims };
        delete nextClaims.admin;
        nextClaims.role = 'customer';
        await adminAuth.setCustomUserClaims(adminId, nextClaims);
      }

      await adminAuth.revokeRefreshTokens(adminId);
    } catch (err) {
      console.error(`Failed syncing custom claim for ${adminId}:`, err);
    }
  }
);

/**
 * Firestore Trigger: Securely aggregate `ratingAvg` and `reviewCount`
 * on `/products/{productId}` whenever a review is added or deleted.
 */
export const aggregateProductRatings = onDocumentWritten(
  {
    document: 'products/{productId}/reviews/{reviewId}',
    database: DATABASE_ID,
    region: 'europe-west1',
  },
  async (event) => {
    const productId = event.params.productId;
    const reviewsSnap = await db.collection('products').doc(productId).collection('reviews').get();

    const reviewCount = reviewsSnap.size;
    let total = 0;
    reviewsSnap.forEach((docSnap) => {
      const r = Number(docSnap.data()?.r || 0);
      if (r >= 1 && r <= 5) total += r;
    });

    const ratingAvg = reviewCount > 0 ? Math.round((total / reviewCount) * 10) / 10 : 0;

    await db.collection('products').doc(productId).update({
      ratingAvg,
      reviewCount,
      updatedAt: FieldValue.serverTimestamp(),
    });
  }
);
