async function test() {
  const res = await fetch("http://localhost:3000/api/staff/mutate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      op: "createAgendaClosure",
      input: {
        date: "2026-09-24",
        startTime: "13:00",
        endTime: "14:00",
        reason: "Test API"
      }
    })
  });
  const data = await res.json();
  console.log(res.status, data);
}
test();
