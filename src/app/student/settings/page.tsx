import { requireUser } from "@/lib/auth";
import { setVoiceConsent } from "../actions";

export default async function Settings() {
  const u = await requireUser("student");
  return (
    <div className="card max-w-lg space-y-3">
      <h1>Settings</h1>
      <h2>Voice recording permission</h2>
      {u.voice_consent_at ? (
        <>
          <p>You agreed on {new Date(u.voice_consent_at).toLocaleDateString("en-GB")}.</p>
          <form action={setVoiceConsent.bind(null, false)}><button className="btn-ghost">Withdraw permission (stop new recordings)</button></form>
        </>
      ) : (
        <p>You have not given permission yet. The site will ask you the first time you record.</p>
      )}
    </div>
  );
}
