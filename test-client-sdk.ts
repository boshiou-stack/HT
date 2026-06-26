import { initializeApp } from "firebase/app";
import { getFirestore, collection, addDoc, getDocs } from "firebase/firestore";
import fs from "fs";

async function testClientSDK() {
  const config = JSON.parse(fs.readFileSync("./firebase-applet-config.json", "utf8"));
  
  const app = initializeApp(config);
  const db = getFirestore(app, config.firestoreDatabaseId);
  
  try {
    console.log(`Testing Client SDK on database: ${config.firestoreDatabaseId}`);
    const colRef = collection(db, "diag");
    
    // Try adding a document (UNAUTHENTICATED)
    console.log("Attempting unauthenticated write...");
    const docRef = await addDoc(colRef, {
      test: "client-sdk-unauthenticated",
      time: new Date().toISOString()
    });
    console.log("SUCCESS: Client SDK wrote document:", docRef.id);
    
    console.log("Attempting to list users collection...");
    const usersSnap = await getDocs(collection(db, "users"));
    console.log("Users count:", usersSnap.size);
  } catch (e: any) {
    console.error("FAILURE:", e.message);
  }
}

testClientSDK();
