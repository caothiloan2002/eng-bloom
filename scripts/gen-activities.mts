// Build activities for a lesson without the server: node --conditions=react-server --env-file=.env.local --import tsx scripts/gen-activities.mts <lessonId>
import { generateActivities, activitiesFor } from "../src/lib/lessons";
const id = Number(process.argv[2]);
console.log("warning:", await generateActivities(id));
for (const a of await activitiesFor(id, false)) console.log(a.type, a.payload.length, "bytes");
