import { GoogleAuth } from "google-auth-library";
import fs from "fs";

async function getRules() {
  const config = JSON.parse(fs.readFileSync("./firebase-applet-config.json", "utf8"));
  const auth = new GoogleAuth({
    scopes: 'https://www.googleapis.com/auth/cloud-platform'
  });
  const client = await auth.getClient();
  const projectId = config.projectId;
  const databaseId = config.firestoreDatabaseId;
  
  // Actually rules are managed via 'projects.releases' and 'projects.rulesets'
  // But we can check the firestore config
  const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/${databaseId}`;
  
  try {
    const res = await client.request({ url });
    console.log("Database Info:", JSON.stringify(res.data, null, 2));
  } catch (e: any) {
    console.error("Failed to get database info:", e.response?.data || e.message);
  }
}

getRules();
