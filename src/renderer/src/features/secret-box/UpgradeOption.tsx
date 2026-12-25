import { t as uiText, useI18n as useUiLocale } from '@renderer/i18n'
import { useEffect, useState } from 'react'
import { cn } from '@renderer/lib/utils'

interface Props {
  checked: boolean
  /** An unlock is in progress, with or without the upgrade. */
  busy: boolean
  onChange: (checked: boolean) => void
  /** Stops the upgrade; ignored by main once the new files are being switched in. */
  onCancel: () => void
  /** Styling for the dark Private Box sign-in panel. */
  dark?: boolean
}

/** Explicit consent to re-encrypt an older box while unlocking it, plus progress. */
export function UpgradeOption({ checked, busy, onChange, onCancel, dark }: Props): JSX.Element {
  useUiLocale()
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)
  const [cancelling, setCancelling] = useState(false)
  const running = busy && checked
  useEffect(() => {
    if (!running) { setProgress(null); setCancelling(false); return }
    return window.devutils.privateBox.onUpgradeProgress((done, total) => setProgress({ done, total }))
  }, [running])
  const switching = !!progress && progress.done === progress.total
  return (
    <div className={cn('space-y-2 rounded-mac border p-3 text-[12px] leading-relaxed', dark ? 'border-white/20 text-white/80' : 'border-mac-separator text-mac-label-secondary')}>
      <label className={cn('flex items-start gap-2 font-medium', dark ? 'text-white' : 'text-mac-label')}>
        <input type="checkbox" className="mt-0.5" checked={checked} disabled={busy} onChange={(e) => onChange(e.target.checked)} />
        <span>{uiText('Strengthen the protection of this box (recommended)')}</span>
      </label>
      {running ? <>
        <p role="status">{cancelling ? uiText('Cancelling…') : !progress ? uiText('Checking the password…') : switching ? uiText('Switching to the new files…') : uiText('Re-encrypting files: {done} of {total}', { done: progress.done, total: progress.total })}</p>
        {!!progress?.total && <div role="progressbar" aria-label={uiText('Upgrade progress')} aria-valuemin={0} aria-valuemax={progress.total} aria-valuenow={progress.done} className={cn('h-1.5 overflow-hidden rounded-full', dark ? 'bg-white/20' : 'bg-mac-control')}>
          <div className="h-full rounded-full bg-mac-accent-fill" style={{ width: `${100 * progress.done / progress.total}%` }} />
        </div>}
        <button type="button" className={cn('w-full', dark ? 'mac-btn border border-white/30 bg-white/10 text-white hover:bg-white/20' : 'mac-btn-secondary')} disabled={cancelling || !progress || switching} onClick={() => { setCancelling(true); onCancel() }}>{uiText('Cancel upgrade')}</button>
      </> : <>
        <p>{uiText('This box uses an older format, so a stolen copy is easier to crack. The upgrade re-encrypts every file and keeps the originals until all new files are verified.')}</p>
        {checked && <p>{uiText('Older DevFusion versions cannot open the box afterwards. Backups you made before keep the weaker protection, so make a new backup.')}</p>}
      </>}
    </div>
  )
}
