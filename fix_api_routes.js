const fs = require("fs");
const files = ["src/app/api/copilot/chat/route.ts", "src/app/api/copilot/facts/route.ts", "src/app/api/staff/profile/route.ts"];
files.forEach(f => {
  let content = fs.readFileSync(f, "utf8");
  // Reset all `session.barberId ?? undefined ?? undefined`
  content = content.replace(/session\.barberId(\s*\?\?\s*undefined)+/g, "session.barberId");
  // Replace `session.barberId` when it's passed as an argument or value that expects string | undefined
  // For chat/route.ts and facts/route.ts:
  content = content.replace(/barberId: session\.barberId,/g, "barberId: session.barberId ?? undefined,");
  // For profile/route.ts:
  content = content.replace(/barberId: session\.barberId/g, "barberId: session.barberId ?? undefined");
  fs.writeFileSync(f, content);
});
