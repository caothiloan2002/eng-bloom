import { Icon } from "./Icon";

/** One audio together with its script. Used when a lesson is made and when it is edited. */
export function AudioFrame({ n, script, onScript, onBlur, onUp, onRemove, children }: { n: number; script: string; onScript: (text: string) => void; onBlur?: () => void; onUp?: () => void; onRemove?: () => void; children: React.ReactNode }) {
  return (
    <section aria-label={`Audio ${n}`} className="border border-rule bg-paper p-4 pt-2">
      <div className="flex min-h-11 items-center">
        <h3 className="flex-1">Audio {n}</h3>
        {onUp && <button type="button" className="grid size-11 cursor-pointer place-items-center" aria-label={`Move audio ${n} up`} onClick={onUp}><Icon name="up" /></button>}
        {onRemove && <button type="button" className="grid size-11 cursor-pointer place-items-center text-pillar-deep" aria-label={`Remove audio ${n}`} onClick={onRemove}><Icon name="cross" /></button>}
      </div>
      <div className="space-y-4">
        {children}
        <label className="block">
          Script of this audio
          <textarea className="input mt-1 field-sizing-content max-h-96 min-h-28" aria-label={`Script of audio ${n}`} placeholder={"Anna: Any plans for the weekend?\nTom: Not yet."} value={script} onChange={(e) => onScript(e.target.value)} onBlur={onBlur} />
        </label>
      </div>
    </section>
  );
}
