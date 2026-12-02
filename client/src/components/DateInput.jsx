import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react'
import { fmtDate } from '../utils/dates'

// Drop-in replacement for <input type="date"> that shows "2nd Dec'26" instead of the browser's
// own dd/mm/yyyy. A real (invisible) date input sits on top, so value / onChange(e) / onBlur /
// onKeyDown / min / max / refs all behave exactly like before; clicking opens the native calendar.
//
// style / className style the visible box (as they did the old input). `placeholder` shows when
// empty. `autoOpen` opens the calendar on mount (sheet cells). An × clears the value unless
// `required` is set.
const DateInput = forwardRef(function DateInput(
  { value, onChange, style, className, placeholder = 'Pick a date', autoOpen, required, disabled, ...rest },
  ref,
) {
  const inputRef = useRef(null)
  useImperativeHandle(ref, () => inputRef.current)

  useEffect(() => {
    if (autoOpen) { try { inputRef.current?.showPicker?.() } catch { /* needs a user gesture */ } }
  }, [autoOpen])

  const open = () => { if (!disabled) { try { inputRef.current?.showPicker?.() } catch { /* ignore */ } } }
  const clear = e => {
    e.preventDefault(); e.stopPropagation()
    onChange?.({ target: { value: '', name: rest.name }, currentTarget: { value: '' } })
  }
  const text = value ? fmtDate(value) : ''

  return (
    <span className={`dt-input ${className || ''}`}
      style={{
        position: 'relative', display: 'inline-flex', alignItems: 'center', gap: 8, boxSizing: 'border-box',
        cursor: disabled ? 'default' : 'pointer', opacity: disabled ? 0.55 : 1, minWidth: 0,
        ...style, colorScheme: undefined,
      }}>
      <span style={{ flex: 1, minWidth: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', color: text ? undefined : '#6a665f' }}>
        {text || placeholder}
      </span>
      {value && !required && !disabled ? (
        <button type="button" aria-label="Clear date" onMouseDown={clear} onClick={clear}
          style={{ position: 'relative', zIndex: 2, background: 'none', border: 'none', padding: 0, margin: 0, color: '#6a665f', cursor: 'pointer', fontSize: 15, lineHeight: 1, display: 'inline-flex' }}>×</button>
      ) : null}
      <svg aria-hidden width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0, opacity: 0.55 }}>
        <rect x="3" y="4.5" width="18" height="16.5" rx="2.5" /><path d="M3 9.5h18M8 2.5v4M16 2.5v4" />
      </svg>
      <input {...rest} ref={inputRef} type="date" value={value || ''} onChange={onChange} required={required} disabled={disabled}
        onClick={e => { e.preventDefault(); open(); rest.onClick?.(e) }}
        onKeyDown={e => { if (e.key === ' ' || (e.key === 'Enter' && !rest.onKeyDown)) { e.preventDefault(); open() } rest.onKeyDown?.(e) }}
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: 0, cursor: 'inherit', border: 'none', padding: 0, margin: 0, colorScheme: 'dark', zIndex: 1 }} />
    </span>
  )
})

export default DateInput
