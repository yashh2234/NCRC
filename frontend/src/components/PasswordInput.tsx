import { useState, type InputHTMLAttributes } from 'react'
import { Eye, EyeOff } from 'lucide-react'

/** A password box with an eye button to show / hide what is typed (only what is typed here: saved passwords stay unreadable) */
export function PasswordInput({ className, style, ...props }: Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>) {
  const [shown, setShown] = useState(false)
  return (
    <span className="pw-field" style={style}>
      <input {...props} className={className} type={shown ? 'text' : 'password'} />
      <button type="button" className="pw-field__eye" onClick={() => setShown((s) => !s)}
        aria-label={shown ? 'Hide password' : 'Show password'} title={shown ? 'Hide password' : 'Show password'} tabIndex={-1}>
        {shown ? <EyeOff size={17} /> : <Eye size={17} />}
      </button>
    </span>
  )
}
