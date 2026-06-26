import { GoogleAuth } from "google-auth-library";
import fs from "fs";

async function listDbs() {
  const auth = new GoogleAuth({
    scopes: 'https://www.googleapis.com/auth/cloud-platform'
  });
  const ambientProjectId = await auth.getProjectId();
  console.log("Checking Project:", ambientProjectId);
  const client = await auth.getClient();
  
  const url = `https://firestore.googleapis.com/v1/projects/${ambientProjectId}/databases`;
  
  try {
    const res = await client.request({ url });
    console.log(JSON.stringify(res.data, null, 2));
  } catch (e: any) {
    console.error("Failed to list databases:", e.response?.data || e.message);
  }
}

listDbs();
