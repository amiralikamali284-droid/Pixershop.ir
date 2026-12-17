#!/usr/bin/env node
/**
 * PIXERSHOP CLI tool to grant or revoke Firebase Admin Custom Claims (`admin: true`).
 *
 * Prerequisites:
 *   1. Install firebase-admin in functions/ or root (e.g. `cd functions && npm install`)
 *   2. Download a Service Account JSON key from Firebase Console -> Project Settings -> Service accounts
 *   3. Set environment variable:
 *        export GOOGLE_APPLICATION_CREDENTIALS="/path/to/service-account.json"
 *
 * Usage:
 *   node scripts/set-admin-claim.mjs grant amiralikamali284@gmail.com "امیرعلی کمالی"
 *   node scripts/set-admin-claim.mjs grant <USER_UID> "نام مدیر"
 *   node scripts/set-admin-claim.mjs revoke <USER_UID>
 */
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

// Resolve firebase-admin from root or functions/node_modules
let adminAppMod;
let adminAuthMod;
let adminFsMod;
try {
  adminAppMod = require('firebase-admin/app');
  adminAuthMod = require('firebase-admin/auth');
  adminFsMod = require('firebase-admin/firestore');
} catch {
  const fnNodeModules = path.resolve(process.cwd(), 'functions/node_modules');
  adminAppMod = require(path.join(fnNodeModules, 'firebase-admin/app'));
  adminAuthMod = require(path.join(fnNodeModules, 'firebase-admin/auth'));
  adminFsMod = require(path.join(fnNodeModules, 'firebase-admin/firestore'));
}

const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
const firebaseConfig = JSON.parse(fs.readFileSync(configPath, 'utf8'));

const [action, identifier, displayName] = process.argv.slice(2);

if (!action || !identifier || !['grant', 'revoke'].includes(action)) {
  console.error('Usage: node scripts/set-admin-claim.mjs <grant|revoke> <email_or_uid> [displayName]');
  process.exit(1);
}

adminAppMod.initializeApp({
  credential: adminAppMod.applicationDefault(),
  projectId: firebaseConfig.projectId,
});

const auth = adminAuthMod.getAuth();
const db =
  firebaseConfig.firestoreDatabaseId && firebaseConfig.firestoreDatabaseId !== '(default)'
    ? adminFsMod.getFirestore(firebaseConfig.firestoreDatabaseId)
    : adminFsMod.getFirestore();

async function main() {
  const user = identifier.includes('@')
    ? await auth.getUserByEmail(identifier.trim())
    : await auth.getUser(identifier.trim());

  const existingClaims = user.customClaims || {};

  if (action === 'grant') {
    await auth.setCustomUserClaims(user.uid, {
      ...existingClaims,
      admin: true,
      role: 'admin',
    });
    await db.collection('admins').doc(user.uid).set(
      {
        uid: user.uid,
        name: displayName || user.displayName || 'مدیر اصلی',
        email: user.email || '',
        role: 'superadmin',
        addedBy: 'cli-script',
        createdAt: adminFsMod.FieldValue.serverTimestamp(),
      },
      { merge: true }
    );
    await auth.revokeRefreshTokens(user.uid);
    console.log(`✅ Admin Custom Claim granted to ${user.email || user.uid} (UID: ${user.uid}).`);
  } else {
    const nextClaims = { ...existingClaims };
    delete nextClaims.admin;
    nextClaims.role = 'customer';
    await auth.setCustomUserClaims(user.uid, nextClaims);
    await db.collection('admins').doc(user.uid).delete();
    await auth.revokeRefreshTokens(user.uid);
    console.log(`🚫 Admin Custom Claim revoked from ${user.email || user.uid} (UID: ${user.uid}).`);
  }
}

main().catch((err) => {
  console.error('❌ Error:', err);
  process.exit(1);
});
