import admin from "firebase-admin";
import { getFirestore } from "firebase-admin/firestore";
import fs from "fs";

async function diag() {
  const config = JSON.parse(fs.readFileSync("./firebase-applet-config.json", "utf8"));
  const databaseId = config.firestoreDatabaseId || "(default)";
  
  process.env.GOOGLE_CLOUD_PROJECT = config.projectId;
  process.env.FIRESTORE_DATABASE = databaseId;
  
  console.log(`Testing Admin SDK (Environment Variables) for Project: ${config.projectId}, DB: ${databaseId}`);
  
  admin.initializeApp();
  
  const db = getFirestore();
  
  try {
    const snap = await db.collection("appointments").limit(1).get();
    console.log("Success! Found appointments:", snap.size);
  } catch (e: any) {
    console.error("FAILED with error:", e.message);
  }
}

diag();
