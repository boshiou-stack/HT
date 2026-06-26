import fs from "fs";

async function testCancel() {
  const config = JSON.parse(fs.readFileSync("./firebase-applet-config.json", "utf8"));
  
  // First, let's create a dummy appointment via the API if possible, or just use the ID from the error
  const appointmentId = "2dboTaUahrJWlcGRdakF";
  const userId = "uDo3wJvhexULkiy8VzxkNLDbyTt2";
  
  console.log(`Testing cancellation for ${appointmentId}...`);
  
  try {
    const res = await fetch("http://localhost:3000/api/cancel-appointment", {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        appointmentId,
        userId,
        reason: "Test cancellation"
      })
    });
    
    const data = await res.json();
    console.log("Response:", JSON.stringify(data, null, 2));
  } catch (e: any) {
    console.error("Test failed:", e.message);
  }
}

testCancel();
