import fs from "fs";

async function diag() {
  const config = JSON.parse(fs.readFileSync("./firebase-applet-config.json", "utf8"));
  const databaseId = config.firestoreDatabaseId || "(default)";
  const projectId = config.projectId;
  
  console.log(`Testing REST API for Project: ${projectId}, DB: ${databaseId}`);
  
  try {
    // Get token from metadata server
    const tokenRes = await fetch("http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token", {
      headers: { "Metadata-Flavor": "Google" }
    });
    const tokenData = await tokenRes.json();
    const token = tokenData.access_token;
    
    console.log("Got token from metadata server.");
    
    // Call Firestore REST API
    const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/${databaseId}/documents/appointments?pageSize=1`;
    const res = await fetch(url, {
      headers: { 
        "Authorization": `Bearer ${token}`
      }
    });
    
    const data = await res.json();
    if (res.ok) {
      console.log("Success! Found appointments:", data.documents?.length || 0);
    } else {
      console.error("REST FAILED:", JSON.stringify(data, null, 2));
    }
  } catch (e: any) {
    console.error("FAILED with error:", e.message);
  }
}

diag();
