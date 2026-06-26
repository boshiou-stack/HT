import admin from "firebase-admin";
import { getFirestore } from "firebase-admin/firestore";
import fs from "fs";

async function testWrite() {
  const config = JSON.parse(fs.readFileSync("./firebase-applet-config.json", "utf8"));
  
  if (admin.apps.length === 0) {
    admin.initializeApp({
      projectId: config.projectId,
    });
  }
  
  const db = getFirestore(admin.apps[0]!, config.firestoreDatabaseId);
  
  try {
    console.log(`Targeting project: ${config.projectId}, DB: ${config.firestoreDatabaseId}`);
    const docRef = db.collection("diag").doc("write-test");
    await docRef.set({
      timestamp: admin.firestore.FieldValue.serverTimestamp(),
      message: "Admin SDK write test"
    });
    console.log("SUCCESS: Admin SDK wrote to database.");
    
    const snap = await docRef.get();
    console.log("Read back:", snap.data());
  } catch (e: any) {
    console.error("FAILURE:", e.message);
    if (e.code === 7) {
      console.log("IAM/Permission Denied at Service Account level.");
    }
  }
}

testWrite();
