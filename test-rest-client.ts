import fs from "fs";

async function restClient() {
  const config = JSON.parse(fs.readFileSync("./firebase-applet-config.json", "utf8"));
  const apiKey = config.apiKey;
  const projectId = config.projectId;
  const databaseId = config.firestoreDatabaseId;
  
  // Use public REST API for Firestore
  const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/${databaseId}/documents:runQuery?key=${apiKey}`;
  
  console.log(`URL: ${url}`);
  
  try {
    const res = await fetch(url, {
      method: 'POST',
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: 'pointPackages' }],
          limit: 1
        }
      })
    });
    const data = await res.json();
    console.log(JSON.stringify(data, null, 2));
  } catch (e: any) {
    console.error("REST Client failed:", e.message);
  }
}

restClient();
