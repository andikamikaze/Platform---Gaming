import { describe, expect, it } from "vitest";
import { readFirebaseConfig } from "./config";

const env = {
  VITE_FIREBASE_API_KEY: "key",
  VITE_FIREBASE_AUTH_DOMAIN: "auth.example.com",
  VITE_FIREBASE_PROJECT_ID: "project",
  VITE_FIREBASE_APP_ID: "app-id",
};

describe("readFirebaseConfig", () => {
  it("returns null when a required value is missing", () => {
    expect(readFirebaseConfig({ ...env, VITE_FIREBASE_APP_ID: " " })).toBeNull();
    expect(readFirebaseConfig({})).toBeNull();
  });

  it("reads required and optional values", () => {
    expect(
      readFirebaseConfig({ ...env, VITE_FIREBASE_STORAGE_BUCKET: "bucket", VITE_FIREBASE_MESSAGING_SENDER_ID: "123" }),
    ).toEqual({
      apiKey: "key",
      authDomain: "auth.example.com",
      projectId: "project",
      appId: "app-id",
      storageBucket: "bucket",
      messagingSenderId: "123",
    });
  });
});
