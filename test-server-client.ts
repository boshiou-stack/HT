import { initializeApp } from "firebase/app";
import { getFirestore, collection, addDoc, getDocs } from "firebase/firestore";
import fs from "fs";

async function test() {
  const config = JSON.parse(fs.readFileSync("./firebase-applet-config.json", "utf8"));
  const app = initializeApp(config);
  const db = getFirestore(app, config.firestoreDatabaseId);

  try {
    console.log("Testing Client SDK on server...");
    const ref = await addDoc(collection(db, "diag"), {
      server_time: new Date().toISOString(),
      source: "client-sdk-on-server"
    });
    console.log("Success! Created doc:", ref.id);
    
    const snap = await getDocs(collection(db, "diag"));
    console.log("Diag count:", snap.size);
  } catch (e: any) {
    console.error("Failed:", e.message);
  }
}
test();
