import fs from "fs";

async function testBooking() {
  const userId = "uDo3wJvhexULkiy8VzxkNLDbyTt2";
  const teacherId = "teacher_123";
  
  console.log(`Testing booking for ${userId}...`);
  
  try {
    const res = await fetch("http://localhost:3000/api/book-with-points", {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId,
        teacherId,
        serviceId: "service_1",
        serviceName: "Test Lesson",
        startTime: new Date(Date.now() + 86400000).toISOString(),
        endTime: new Date(Date.now() + 86400000 + 3600000).toISOString(),
        points: 500
      })
    });
    
    const data = await res.json();
    console.log("Response:", JSON.stringify(data, null, 2));
  } catch (e: any) {
    console.error("Test failed:", e.message);
  }
}

testBooking();
