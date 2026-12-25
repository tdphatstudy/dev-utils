import { t as uiText, useI18n as useUiLocale } from '@renderer/i18n'
import { useId } from 'react'
import { cn } from '@renderer/lib/utils'

interface Props {
  label: string
  confirmLabel: string
  value: string
  confirmation: string
  /** Current rule violation, or null when the pair can be submitted. */
  problem: string | null
  onChange: (value: string) => void
  onConfirmationChange: (value: string) => void
  onSubmit: () => void
  disabled?: boolean
  autoFocus?: boolean
  /** Styling for the dark Private Box sign-in panel. */
  dark?: boolean
}

/** Password + confirmation pair for a box that has never had a password. */
export function NewPasswordFields({ label, confirmLabel, value, confirmation, problem, onChange, onConfirmationChange, onSubmit, disabled, autoFocus, dark }: Props): JSX.Element {
  useUiLocale()
  const problemId = useId()
  // Stay quiet until the user has typed something that can actually be judged.
  const visibleProblem = confirmation ? problem : null
  const input = (text: string, current: string, change: (next: string) => void, focus: boolean, invalid: boolean): JSX.Element => (
    <label className="block text-[12px]">
      <span className={cn('mb-1 block', dark ? 'text-white/80' : 'text-mac-label-secondary')}>{text}</span>
      <input
        type="password"
        className={cn('mac-input w-full font-mono', dark && 'mac-vault-input border-white/30 bg-white/10 text-white placeholder:text-white/70')}
        value={current}
        disabled={disabled}
        autoFocus={focus}
        autoComplete="new-password"
        aria-invalid={invalid}
        aria-describedby={invalid ? problemId : undefined}
        onChange={(e) => change(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); onSubmit() } }}
      />
    </label>
  )
  return (
    <div className="space-y-3">
      {input(label, value, onChange, !!autoFocus, false)}
      {input(confirmLabel, confirmation, onConfirmationChange, false, !!visibleProblem)}
      {visibleProblem && <p id={problemId} role="status" className={cn('text-[12px]', dark ? 'text-red-300' : 'text-mac-danger')}>{uiText(visibleProblem)}</p>}
    </div>
  )
}
