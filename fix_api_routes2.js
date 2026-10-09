const fs = require("fs");
const files = ["src/app/api/copilot/chat/route.ts", "src/app/api/copilot/facts/route.ts", "src/app/api/staff/profile/route.ts"];
files.forEach(f => {
  let content = fs.readFileSync(f, "utf8");
  // Change `session.barberId` to `session.barberId || undefined` when passed where `string | undefined` is expected.
  // Wait, let's just make `barberId?: string | null` in `SessionUser` or fix the types of those functions to accept `null`.
  // The functions are `loadCopilotFacts(barberId: string | undefined)`, `processProactiveInsights(...)`.
  content = content.replace(/barberId: session\.barberId( \?\? undefined)?,?/g, "barberId: session.barberId || undefined,");
  fs.writeFileSync(f, content);
});
