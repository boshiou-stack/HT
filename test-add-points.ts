import fs from "fs";

async function testAddPoints() {
  const userId = "uDo3wJvhexULkiy8VzxkNLDbyTt2";
  
  console.log(`Testing add points for ${userId}...`);
  
  try {
    const res = await fetch("http://localhost:3000/api/demo-add-points", {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId,
        points: 1000,
        packageId: "p1000"
      })
    });
    
    const data = await res.json();
    console.log("Response:", JSON.stringify(data, null, 2));
  } catch (e: any) {
    console.error("Test failed:", e.message);
  }
}

testAddPoints();
