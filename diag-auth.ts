import admin from "firebase-admin";
import { getFirestore } from "firebase-admin/firestore";
import fs from "fs";

async function diag() {
  const config = JSON.parse(fs.readFileSync("./firebase-applet-config.json", "utf8"));
  console.log("Config Project:", config.projectId);
  console.log("Config DB:", config.firestoreDatabaseId);

  if (admin.apps.length > 0) {
    await Promise.all(admin.apps.map(app => app?.delete()));
  }

  admin.initializeApp(); // Use ambient defaults
  const db = getFirestore(); // Use ambient defaults
  const settings = (db as any)._settings;
  console.log("Firestore Settings Project:", settings.projectId);
  console.log("Firestore Settings DB:", settings.databaseId);
  console.log("Auth Project (ambient):", process.env.GOOGLE_CLOUD_PROJECT);

  try {
    console.log("Attempting read...");
    const snap = await db.collection("diag").limit(1).get();
    console.log("Success! Read size:", snap.size);
  } catch (e: any) {
    console.error("Error message:", e.message);
    console.error("Error code:", e.code);
  }
}

diag();
