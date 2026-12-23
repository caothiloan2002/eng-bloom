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
          <p>You agreed on {new Date(u.voice_consent_at).toLocaleDateString("en-GB")}. Your voice is never stored. We keep only the text of your talks, for you and your teacher.</p>
          <form action={setVoiceConsent.bind(null, false)}><button className="btn-ghost">Stop new recordings</button></form>
        </>
      ) : (
        <p>Recording is off. We will ask you the first time you record.</p>
      )}
    </div>
  );
}
