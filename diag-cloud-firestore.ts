import { Firestore } from "@google-cloud/firestore";
import fs from "fs";

async function diag() {
  const config = JSON.parse(fs.readFileSync("./firebase-applet-config.json", "utf8"));
  const databaseId = config.firestoreDatabaseId || "(default)";
  
  console.log(`Testing @google-cloud/firestore for Project: ${config.projectId}, DB: ${databaseId}`);
  
  const firestore = new Firestore({
    projectId: config.projectId,
    databaseId: databaseId
  });
  
  try {
    const snap = await firestore.collection("appointments").limit(1).get();
    console.log("Success! Found appointments:", snap.size);
  } catch (e: any) {
    console.error("FAILED with error:", e.message);
  }
}

diag();
