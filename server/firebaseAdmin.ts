import fs from 'node:fs';
import path from 'node:path';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { FieldValue, getFirestore, type Firestore } from 'firebase-admin/firestore';

export interface FirebaseAppletConfig {
  projectId?: string;
  firestoreDatabaseId?: string;
}

export interface ResolvedFirebaseAdminConfig {
  projectId: string;
  databaseId: string;
}

function loadOptionalFirebaseAppletConfig(): FirebaseAppletConfig {
  const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  if (!fs.existsSync(configPath)) {
    return {};
  }
  try {
    const raw = fs.readFileSync(configPath, 'utf8');
    return JSON.parse(raw) as FirebaseAppletConfig;
  } catch {
    return {};
  }
}

export function resolveFirebaseAdminConfig(
  env: Record<string, string | undefined> = process.env,
  fileConfig: FirebaseAppletConfig = loadOptionalFirebaseAppletConfig(),
): ResolvedFirebaseAdminConfig {
  const envProjectId = (env['FIREBASE_PROJECT_ID'] || env['GOOGLE_CLOUD_PROJECT'] || '').trim();
  const envDatabaseId = (
    env['FIREBASE_DATABASE_ID'] ||
    env['FIREBASE_FIRESTORE_DATABASE_ID'] ||
    ''
  ).trim();

  const fileProjectId = (fileConfig.projectId || '').trim();
  const fileDatabaseId = (fileConfig.firestoreDatabaseId || '').trim();

  const projectId = envProjectId || fileProjectId;
  const databaseId =
    envDatabaseId ||
    (!envProjectId || envProjectId === fileProjectId ? fileDatabaseId : '');

  if (
    !projectId ||
    projectId === 'remixed-project-id' ||
    databaseId === 'remixed-firestore-database-id'
  ) {
    throw new Error(
      'Firebase ainda não foi configurado. Defina FIREBASE_PROJECT_ID no .env ou forneça firebase-applet-config.json.',
    );
  }

  return { projectId, databaseId };
}

let cachedDb: Firestore | null = null;

export function getAdminFirestore(): Firestore {
  if (cachedDb) return cachedDb;

  const { projectId, databaseId } = resolveFirebaseAdminConfig();

  const app = getApps().length > 0 ? getApp() : initializeApp({ projectId });
  cachedDb =
    databaseId && databaseId !== '(default)'
      ? getFirestore(app, databaseId)
      : getFirestore(app);

  return cachedDb;
}

export function isFirestorePermissionDenied(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const errObj = error as { code?: unknown; message?: unknown; details?: unknown };
  if (errObj.code === 7 || errObj.code === 'PERMISSION_DENIED') return true;
  const msg = `${String(errObj.message || '')} ${String(errObj.details || '')}`;
  return msg.includes('PERMISSION_DENIED') || msg.includes('Missing or insufficient permissions');
}

export { FieldValue };
