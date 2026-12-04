import Select from 'react-select'
import DateInput from '../../../components/DateInput'
import { C, inputStyle, labelStyle, selectStyles } from './fbUi'

// Custom columns as form fields in a drawer. values: { cf_n: value }; onChange(key, value).
export default function CustomFields({ fields, values, onChange }) {
  if (!fields.length) return null
  return (
    <section style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
      {fields.map(f => {
        const v = values[f.key] ?? ''
        const wide = f.type === 'longtext' || f.type === 'text'
        return (
          <div key={f.key} style={{ gridColumn: wide ? '1 / -1' : 'auto', minWidth: 0 }}>
            {f.type !== 'check' && <label style={labelStyle}>{f.label}</label>}
            {f.type === 'longtext' ? (
              <textarea rows={3} value={v} onChange={e => onChange(f.key, e.target.value)} style={{ ...inputStyle(), resize: 'vertical', lineHeight: 1.5 }} />
            ) : f.type === 'date' ? (
              <DateInput value={v} onChange={e => onChange(f.key, e.target.value)} style={inputStyle()} />
            ) : f.type === 'select' ? (
              <Select options={(f.options || []).map(o => ({ value: o, label: o }))} value={v ? { value: v, label: v } : null}
                onChange={o => onChange(f.key, o?.value || '')} isClearable placeholder="Pick…" styles={selectStyles()} menuPortalTarget={document.body} />
            ) : f.type === 'check' ? (
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 10, cursor: 'pointer', color: C.text, fontSize: 14, marginTop: 24 }}>
                <input type="checkbox" checked={!!v} onChange={e => onChange(f.key, e.target.checked)} style={{ width: 17, height: 17, accentColor: C.accent }} />
                {f.label}
              </label>
            ) : (
              <input value={v} inputMode={f.type === 'number' ? 'decimal' : undefined}
                onChange={e => { const t = e.target.value; if (f.type === 'number' && t && !/^-?\d*[.,]?\d*$/.test(t)) return; onChange(f.key, t) }}
                style={inputStyle()} />
            )}
          </div>
        )
      })}
    </section>
  )
}
