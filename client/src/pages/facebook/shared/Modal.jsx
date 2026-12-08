import { useEffect } from 'react'
import { C, btn } from './fbUi'

// Centered dialog. Esc and backdrop click close it.
export default function Modal({ title, subtitle, onClose, children, footer, width = 440, zIndex = 1200 }) {
  useEffect(() => {
    const onKey = e => { if (e.key === 'Escape') { e.stopPropagation(); onClose?.() } }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onClose])

  return (
    <div onMouseDown={e => { if (e.target === e.currentTarget) onClose?.() }}
      style={{ position: 'fixed', inset: 0, background: 'rgba(15,15,15,0.45)', backdropFilter: 'blur(2px)', zIndex, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
      <div role="dialog" aria-modal="true" aria-label={title}
        style={{ width: '100%', maxWidth: width, maxHeight: '88vh', display: 'flex', flexDirection: 'column', background: C.card, border: `1px solid ${C.borderStrong}`, borderRadius: 8, boxShadow: '0 24px 64px rgba(15,15,15,0.121)' }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, padding: '16px 20px 12px' }}>
          <div>
            <h3 style={{ margin: 0, color: C.text, fontSize: 16, fontWeight: 700 }}>{title}</h3>
            {subtitle && <p style={{ margin: '3px 0 0', color: C.muted, fontSize: 14 }}>{subtitle}</p>}
          </div>
          <button onClick={onClose} aria-label="Close" style={btn.icon}>
            <svg width="16" height="16" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" d="M6 18L18 6M6 6l12 12" /></svg>
          </button>
        </div>
        <div style={{ padding: '4px 20px 16px', overflowY: 'auto' }}>{children}</div>
        {footer && (
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, padding: '12px 20px', borderTop: `1px solid ${C.border}`, background: 'rgba(15,15,15,0.026)', borderRadius: '0 0 14px 14px' }}>
            {footer}
          </div>
        )}
      </div>
    </div>
  )
}
