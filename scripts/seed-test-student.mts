// Dev helper: create a test student and publish + assign a lesson to them.
// node --conditions=react-server --env-file=.env.local --import tsx scripts/seed-test-student.mts <lessonId>
import { one, run } from "../src/lib/db";
import { hashPassword } from "../src/lib/password";
import { generateActivities } from "../src/lib/lessons";

const lessonId = Number(process.argv[2]);
if (!(await one("select 1 from lessons where id = ?", lessonId))) throw new Error(`lesson ${lessonId} not found`);
await run(
  "insert or ignore into users (role, login, display_name, pw_hash, must_change_pw, parent_consent) values ('student', 'test', 'Test Student', ?, 0, 1)",
  hashPassword("test1234"),
);
const s = (await one<{ id: number }>("select id from users where login = 'test'"))!;
console.log("quiz warning:", await generateActivities(lessonId));
await run("update lessons set status = 'published' where id = ?", lessonId);
await run("insert or ignore into assignments (lesson_id, student_id) values (?, ?)", lessonId, s.id);
console.log("assigned lesson", lessonId, "to student", s.id);
