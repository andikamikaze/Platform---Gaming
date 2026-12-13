export interface FirebaseWebConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  appId: string;
  storageBucket?: string;
  messagingSenderId?: string;
}

type EnvLike = Record<string, string | boolean | undefined>;

/**
 * Firebase web config comes from Vite env vars so no project keys are baked
 * into the repository. Web API keys are public, but env keeps deployments
 * (preview / production) separate.
 */
export function readFirebaseConfig(env: EnvLike = import.meta.env as unknown as EnvLike): FirebaseWebConfig | null {
  const value = (key: string): string => {
    const raw = env[key];
    return typeof raw === "string" ? raw.trim() : "";
  };

  const config = {
    apiKey: value("VITE_FIREBASE_API_KEY"),
    authDomain: value("VITE_FIREBASE_AUTH_DOMAIN"),
    projectId: value("VITE_FIREBASE_PROJECT_ID"),
    appId: value("VITE_FIREBASE_APP_ID"),
  };
  if (Object.values(config).some((entry) => !entry)) return null;

  const storageBucket = value("VITE_FIREBASE_STORAGE_BUCKET");
  const messagingSenderId = value("VITE_FIREBASE_MESSAGING_SENDER_ID");
  return {
    ...config,
    ...(storageBucket ? { storageBucket } : {}),
    ...(messagingSenderId ? { messagingSenderId } : {}),
  };
}
