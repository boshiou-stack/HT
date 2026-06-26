async function check() {
  try {
    const res = await fetch("http://localhost:3000/api/system-check");
    const data = await res.json();
    console.log(JSON.stringify(data, null, 2));
  } catch (e: any) {
    console.log("Check failed:", e.message);
  }
}
check();
