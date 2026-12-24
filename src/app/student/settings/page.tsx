import { requireUser } from "@/lib/auth";
import { setVoiceConsent } from "../actions";

export default async function Settings() {
  const u = await requireUser("student");
  return (
    <div className="wrap max-w-2xl space-y-4 py-10">
      <h1>Settings</h1>
      <h2>Voice recording</h2>
      {u.voice_consent_at ? (
        <>
          <p>You agreed on {new Date(u.voice_consent_at).toLocaleDateString("en-GB")}. Only you and your teacher can listen to your talks. We delete the sound after 30 days and keep the text.</p>
          <form action={setVoiceConsent.bind(null, false)}><button className="btn-ghost">Stop recording and delete my voice</button></form>
        </>
      ) : (
        <p>Recording is off. We will ask you the first time you record.</p>
      )}
    </div>
  );
}
