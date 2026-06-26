import { GoogleAuth } from "google-auth-library";

async function checkDefault() {
  const auth = new GoogleAuth();
  const projectId = await auth.getProjectId();
  console.log("Default Project ID:", projectId);
}

checkDefault();
