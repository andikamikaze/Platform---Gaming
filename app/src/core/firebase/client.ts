import { getApps, initializeApp, type FirebaseApp } from "firebase/app";
import { getAuth, signInAnonymously, type Auth, type User } from "firebase/auth";
import { getDatabase, type Database } from "firebase/database";
import { getFirestore, type Firestore } from "firebase/firestore";
import { readFirebaseConfig } from "./config";

export interface FirebaseServices {
  app: FirebaseApp;
  auth: Auth;
  db: Firestore;
  /** Realtime Database: WebRTC signaling and realtime relays. */
  database: Database;
}

let cached: FirebaseServices | null = null;

export function hasFirebaseConfig(): boolean {
  return readFirebaseConfig() !== null;
}

export function getFirebaseServices(): FirebaseServices {
  if (cached) return cached;
  const config = readFirebaseConfig();
  if (!config) {
    throw new Error("Firebase belum dikonfigurasi. Isi .env.local dari .env.example.");
  }
  const app = getApps()[0] ?? initializeApp(config);
  cached = { app, auth: getAuth(app), db: getFirestore(app), database: getDatabase(app) };
  return cached;
}

/** Anonymous auth is shared by rooms and the community page. */
export async function ensureSignedIn(): Promise<User> {
  const { auth } = getFirebaseServices();
  if (auth.currentUser) return auth.currentUser;
  const credential = await signInAnonymously(auth);
  return credential.user;
}
