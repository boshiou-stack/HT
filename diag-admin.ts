import admin from "firebase-admin";
import { getFirestore } from "firebase-admin/firestore";
import fs from "fs";

async function diag() {
  const config = JSON.parse(fs.readFileSync("./firebase-applet-config.json", "utf8"));
  const databaseId = config.firestoreDatabaseId || "(default)";
  
  console.log(`Testing Admin SDK for Project: ${config.projectId}, DB: ${databaseId}`);
  
  admin.initializeApp({
    projectId: config.projectId
  });
  
  const db = getFirestore(admin.apps[0]!, databaseId);
  
  try {
    const snap = await db.collection("appointments").limit(1).get();
    console.log("Success! Found appointments:", snap.size);
  } catch (e: any) {
    console.error("FAILED with error:", e.message);
    console.error("Error Code:", e.code);
    console.error("Full Error:", JSON.stringify(e, null, 2));
  }
}

diag();
