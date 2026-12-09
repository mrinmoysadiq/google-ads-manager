import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import Select from 'react-select';
import {
  getSpecialists,
  createSpecialist,
  updateSpecialist,
  getIndustries,
  createIndustry,
  updateIndustry,
  deleteIndustry,
  getPipelineStages,
  createPipelineStage,
  updatePipelineStage,
  deletePipelineStage,
  getOrphanedStages,
  remapStage,
  getSettings,
  updateSettings,
  getTrashLeads,
  restoreTrashLead,
  permanentDeleteLead,
  getFields,
  reorderFields,
  getSources,
  createSource,
  updateSource,
  deleteSource,
  createCustomField,
  updateCustomField,
  deleteCustomField,
} from '../../utils/outreachApi';
import { STAGE_TYPES, stageTypeMeta } from './stageTypes';
import { CUSTOM_FIELD_TYPES, fieldTypeLabel } from './components/LeadFields';
import { ChannelList } from './components/ChannelManager';
import { leadTitle } from './leadDisplay';

// ─── Design tokens ────────────────────────────────────────────────────────────

const selectStyles = {
  control: (base, { isFocused }) => ({
    ...base,
    backgroundColor: '#252525',
    borderColor: isFocused ? '#575ECF' : 'rgba(255,255,255,0.1)',
    boxShadow: 'none',
    '&:hover': { borderColor: '#575ECF' },
    minHeight: '38px',
  }),
  menu: (base) => ({
    ...base,
    backgroundColor: '#252525',
    border: '1px solid rgba(255,255,255,0.12)',
    zIndex: 50,
  }),
  option: (base, { isSelected, isFocused }) => ({
    ...base,
    backgroundColor: isSelected
      ? '#575ECF'
      : isFocused
      ? 'rgba(87,94,207,0.15)'
      : 'transparent',
    color: '#e3e2e0',
    cursor: 'pointer',
  }),
  singleValue: (base) => ({ ...base, color: '#e3e2e0' }),
  placeholder: (base) => ({ ...base, color: '#a6a5a1' }),
  input: (base) => ({ ...base, color: '#e3e2e0' }),
};

const inputClass =
  'w-full rounded-lg px-3 py-2 text-sm focus:outline-none bg-[#252525] border border-white/10 text-[#e3e2e0] focus:border-[#575ECF]';

// ─── Small reusable primitives ────────────────────────────────────────────────

function Spinner() {
  return (
    <svg
      className="animate-spin h-5 w-5 text-[#575ECF]"
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      viewBox="0 0 24 24"
    >
      <circle
        className="opacity-25"
        cx="12"
        cy="12"
        r="10"
        stroke="currentColor"
        strokeWidth="4"
      />
      <path
        className="opacity-75"
        fill="currentColor"
        d="M4 12a8 8 0 018-8v8H4z"
      />
    </svg>
  );
}

function Badge({ active }) {
  return active ? (
    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-green-500/15 text-[#22c55e]">
      Active
    </span>
  ) : (
    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-white/5 text-[#a6a5a1]">
      Inactive
    </span>
  );
}

function Btn({ variant = 'ghost', size = 'sm', className = '', ...props }) {
  const variants = {
    primary:
      'bg-[#575ECF] hover:bg-[#6B72D8] text-white border-transparent',
    ghost:
      'bg-white/5 hover:bg-white/10 text-[#e3e2e0] border-white/10',
    danger:
      'bg-[#ef4444]/10 hover:bg-[#ef4444]/20 text-[#ef4444] border-[#ef4444]/30',
    warning:
      'bg-[#f59e0b]/10 hover:bg-[#f59e0b]/20 text-[#f59e0b] border-[#f59e0b]/30',
  };
  const sizes = {
    sm: 'px-3 py-1.5 text-xs',
    md: 'px-4 py-2 text-sm',
  };
  return (
    <button
      className={`inline-flex items-center gap-1.5 rounded-lg border font-medium transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${variants[variant]} ${sizes[size]} ${className}`}
      {...props}
    />
  );
}

// ─── Section: Specialists ─────────────────────────────────────────────────────

function SpecialistsSection({ specialists, setSpecialists }) {
  const [editingId, setEditingId] = useState(null);
  const [editForm, setEditForm] = useState({ name: '', manager_id: null, active: 1 });
  const [saving, setSaving] = useState(false);

  const [addName, setAddName] = useState('');
  const [addManagerId, setAddManagerId] = useState(null);
  const [adding, setAdding] = useState(false);

  const activeSpecialists = specialists.filter((s) => s.active);

  function managerOptions(excludeId = null) {
    return activeSpecialists
      .filter((s) => s.id !== excludeId)
      .map((s) => ({ value: s.id, label: s.name }));
  }

  function startEdit(specialist) {
    setEditingId(specialist.id);
    setEditForm({
      name: specialist.name,
      manager_id: specialist.manager_id,
      active: specialist.active,
    });
  }

  function cancelEdit() {
    setEditingId(null);
    setEditForm({ name: '', manager_id: null, active: 1 });
  }

  async function saveEdit(id) {
    if (!editForm.name.trim()) {
      toast.error('Name is required');
      return;
    }
    setSaving(true);
    const prev = specialists.find((s) => s.id === id);
    // Optimistic update
    setSpecialists((prev_) =>
      prev_.map((s) =>
        s.id === id
          ? {
              ...s,
              name: editForm.name.trim(),
              manager_id: editForm.manager_id,
              manager_name:
                specialists.find((x) => x.id === editForm.manager_id)?.name || null,
              active: editForm.active,
            }
          : s
      )
    );
    cancelEdit();
    try {
      await updateSpecialist(id, {
        name: editForm.name.trim(),
        manager_id: editForm.manager_id,
        active: editForm.active,
      });
      toast.success('Specialist updated');
    } catch (err) {
      // Revert
      setSpecialists((prev_) => prev_.map((s) => (s.id === id ? prev : s)));
      toast.error(err?.response?.data?.error || 'Failed to update specialist');
    } finally {
      setSaving(false);
    }
  }

  async function deactivate(specialist) {
    const prev = { ...specialist };
    setSpecialists((prev_) =>
      prev_.map((s) => (s.id === specialist.id ? { ...s, active: 0 } : s))
    );
    try {
      await updateSpecialist(specialist.id, { active: 0 });
      toast.success(`${specialist.name} deactivated`);
    } catch (err) {
      setSpecialists((prev_) =>
        prev_.map((s) => (s.id === specialist.id ? prev : s))
      );
      toast.error(err?.response?.data?.error || 'Failed to deactivate');
    }
  }

  async function handleAdd() {
    if (!addName.trim()) {
      toast.error('Name is required');
      return;
    }
    setAdding(true);
    try {
      const created = await createSpecialist({
        name: addName.trim(),
        manager_id: addManagerId,
      });
      setSpecialists((prev_) => [...prev_, created]);
      setAddName('');
      setAddManagerId(null);
      toast.success('Specialist added');
    } catch (err) {
      toast.error(err?.response?.data?.error || 'Failed to add specialist');
    } finally {
      setAdding(false);
    }
  }

  return (
    <div className="bg-[#202020] border border-white/[0.08] rounded-xl p-6">
      <div className="flex items-center justify-between mb-5">
        <h2 className="text-base font-semibold text-[#e3e2e0]">Specialists</h2>
      </div>

      {specialists.length === 0 ? (
        <p className="text-sm text-[#a6a5a1] py-4 text-center">
          No specialists yet. Add one below.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-white/[0.06]">
                <th className="text-left py-2 px-3 text-xs font-medium text-[#a6a5a1] uppercase tracking-wide">
                  Name
                </th>
                <th className="text-left py-2 px-3 text-xs font-medium text-[#a6a5a1] uppercase tracking-wide">
                  Manager
                </th>
                <th className="text-left py-2 px-3 text-xs font-medium text-[#a6a5a1] uppercase tracking-wide">
                  Status
                </th>
                <th className="text-right py-2 px-3 text-xs font-medium text-[#a6a5a1] uppercase tracking-wide">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody>
              {specialists.map((specialist) =>
                editingId === specialist.id ? (
                  <tr
                    key={specialist.id}
                    className="border-b border-white/[0.04] bg-[#252525]"
                  >
                    <td className="py-2 px-3">
                      <input
                        className={inputClass}
                        value={editForm.name}
                        onChange={(e) =>
                          setEditForm((f) => ({ ...f, name: e.target.value }))
                        }
                        onKeyDown={(e) => e.key === 'Enter' && saveEdit(specialist.id)}
                        autoFocus
                      />
                    </td>
                    <td className="py-2 px-3 min-w-[180px]">
                      <Select
                        styles={selectStyles}
                        isClearable
                        placeholder="No manager"
                        options={managerOptions(specialist.id)}
                        value={
                          editForm.manager_id
                            ? {
                                value: editForm.manager_id,
                                label:
                                  specialists.find(
                                    (s) => s.id === editForm.manager_id
                                  )?.name || '',
                              }
                            : null
                        }
                        onChange={(opt) =>
                          setEditForm((f) => ({
                            ...f,
                            manager_id: opt ? opt.value : null,
                          }))
                        }
                      />
                    </td>
                    <td className="py-2 px-3">
                      <button
                        onClick={() =>
                          setEditForm((f) => ({ ...f, active: f.active ? 0 : 1 }))
                        }
                        className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus:outline-none ${
                          editForm.active ? 'bg-[#575ECF]' : 'bg-white/10'
                        }`}
                        role="switch"
                        aria-checked={!!editForm.active}
                      >
                        <span
                          className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                            editForm.active ? 'translate-x-4' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </td>
                    <td className="py-2 px-3">
                      <div className="flex items-center justify-end gap-2">
                        <Btn
                          variant="primary"
                          onClick={() => saveEdit(specialist.id)}
                          disabled={saving}
                        >
                          Save
                        </Btn>
                        <Btn variant="ghost" onClick={cancelEdit} disabled={saving}>
                          Cancel
                        </Btn>
                      </div>
                    </td>
                  </tr>
                ) : (
                  <tr
                    key={specialist.id}
                    className={`border-b border-white/[0.04] hover:bg-white/[0.02] transition-colors ${
                      !specialist.active ? 'opacity-50' : ''
                    }`}
                  >
                    <td className="py-2.5 px-3 text-[#e3e2e0] font-medium">
                      {specialist.name}
                    </td>
                    <td className="py-2.5 px-3 text-[#a6a5a1]">
                      {specialist.manager_name || (
                        <span className="text-white/20 italic">—</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3">
                      <Badge active={specialist.active} />
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="flex items-center justify-end gap-2">
                        <Btn variant="ghost" onClick={() => startEdit(specialist)}>
                          Edit
                        </Btn>
                        {specialist.active ? (
                          <Btn
                            variant="warning"
                            onClick={() => deactivate(specialist)}
                          >
                            Deactivate
                          </Btn>
                        ) : (
                          <Btn
                            variant="ghost"
                            onClick={async () => {
                              const prev = { ...specialist };
                              setSpecialists((prev_) =>
                                prev_.map((s) =>
                                  s.id === specialist.id ? { ...s, active: 1 } : s
                                )
                              );
                              try {
                                await updateSpecialist(specialist.id, { active: 1 });
                                toast.success(`${specialist.name} reactivated`);
                              } catch (err) {
                                setSpecialists((prev_) =>
                                  prev_.map((s) =>
                                    s.id === specialist.id ? prev : s
                                  )
                                );
                                toast.error('Failed to reactivate');
                              }
                            }}
                          >
                            Reactivate
                          </Btn>
                        )}
                      </div>
                    </td>
                  </tr>
                )
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Add form */}
      <div className="mt-5 pt-5 border-t border-white/[0.06]">
        <p className="text-xs font-medium text-[#a6a5a1] uppercase tracking-wide mb-3">
          Add Specialist
        </p>
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex-1 min-w-[160px]">
            <label className="block text-xs text-[#a6a5a1] mb-1">Name</label>
            <input
              className={inputClass}
              placeholder="Specialist name"
              value={addName}
              onChange={(e) => setAddName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleAdd()}
            />
          </div>
          <div className="flex-1 min-w-[180px]">
            <label className="block text-xs text-[#a6a5a1] mb-1">
              Manager (optional)
            </label>
            <Select
              styles={selectStyles}
              isClearable
              placeholder="No manager"
              options={managerOptions()}
              value={
                addManagerId
                  ? {
                      value: addManagerId,
                      label:
                        specialists.find((s) => s.id === addManagerId)?.name || '',
                    }
                  : null
              }
              onChange={(opt) => setAddManagerId(opt ? opt.value : null)}
            />
          </div>
          <Btn variant="primary" size="md" onClick={handleAdd} disabled={adding}>
            {adding ? 'Adding…' : '+ Add'}
          </Btn>
        </div>
      </div>
    </div>
  );
}

// ─── Section: Industries ──────────────────────────────────────────────────────

function IndustriesSection({ industries, setIndustries }) {
  const [addName, setAddName] = useState('');
  const [adding, setAdding] = useState(false);
  const [renamingId, setRenamingId] = useState(null);
  const [renameValue, setRenameValue] = useState('');

  async function handleAdd() {
    if (!addName.trim()) {
      toast.error('Industry name is required');
      return;
    }
    setAdding(true);
    try {
      const created = await createIndustry({ name: addName.trim() });
      setIndustries((prev) => [...prev, created]);
      setAddName('');
      toast.success('Industry added');
    } catch (err) {
      toast.error(err?.response?.data?.error || 'Failed to add industry');
    } finally {
      setAdding(false);
    }
  }

  async function handleToggle(industry) {
    const prev = { ...industry };
    const newActive = industry.active ? 0 : 1;
    setIndustries((prev_) =>
      prev_.map((i) => (i.id === industry.id ? { ...i, active: newActive } : i))
    );
    try {
      await updateIndustry(industry.id, { active: newActive });
      toast.success(`${industry.name} ${newActive ? 'activated' : 'deactivated'}`);
    } catch (err) {
      setIndustries((prev_) =>
        prev_.map((i) => (i.id === industry.id ? prev : i))
      );
      toast.error(err?.response?.data?.error || 'Failed to update industry');
    }
  }

  async function handleDelete(industry) {
    const prevList = [...industries];
    setIndustries((prev) => prev.filter((i) => i.id !== industry.id));
    try {
      await deleteIndustry(industry.id);
      toast.success(`${industry.name} deleted`);
    } catch (err) {
      setIndustries(prevList);
      toast.error(
        err?.response?.data?.error || err?.message || 'Failed to delete industry'
      );
    }
  }

  function startRename(industry) {
    setRenamingId(industry.id);
    setRenameValue(industry.name);
  }

  async function commitRename(industry) {
    const trimmed = renameValue.trim();
    setRenamingId(null);
    if (!trimmed || trimmed === industry.name) return;
    const prev = { ...industry };
    setIndustries((prev_) =>
      prev_.map((i) => (i.id === industry.id ? { ...i, name: trimmed } : i))
    );
    try {
      await updateIndustry(industry.id, { name: trimmed });
      toast.success('Industry renamed');
    } catch (err) {
      setIndustries((prev_) =>
        prev_.map((i) => (i.id === industry.id ? prev : i))
      );
      toast.error(err?.response?.data?.error || 'Failed to rename industry');
    }
  }

  return (
    <div className="bg-[#202020] border border-white/[0.08] rounded-xl p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <h2 className="text-base font-semibold text-[#e3e2e0]">
          Industries / Niches
        </h2>
        <div className="flex items-center gap-2">
          <input
            className={inputClass + ' !w-48'}
            placeholder="New industry…"
            value={addName}
            onChange={(e) => setAddName(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleAdd()}
          />
          <Btn variant="primary" onClick={handleAdd} disabled={adding}>
            {adding ? 'Adding…' : '+ Add'}
          </Btn>
        </div>
      </div>

      {industries.length === 0 ? (
        <p className="text-sm text-[#a6a5a1] py-4 text-center">
          No industries yet. Add one above.
        </p>
      ) : (
        <ul className="divide-y divide-white/[0.04]">
          {industries.map((industry) => (
            <li
              key={industry.id}
              className={`flex items-center justify-between gap-3 py-2.5 px-1 transition-opacity ${
                !industry.active ? 'opacity-40' : ''
              }`}
            >
              {/* Name / rename */}
              <div className="flex-1 min-w-0">
                {renamingId === industry.id ? (
                  <input
                    className={inputClass}
                    value={renameValue}
                    autoFocus
                    onChange={(e) => setRenameValue(e.target.value)}
                    onBlur={() => commitRename(industry)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') commitRename(industry);
                      if (e.key === 'Escape') setRenamingId(null);
                    }}
                  />
                ) : (
                  <button
                    className="text-sm text-[#e3e2e0] hover:text-white transition-colors text-left truncate max-w-full group"
                    title="Click to rename"
                    onClick={() => startRename(industry)}
                  >
                    {industry.name}
                    <span className="ml-1.5 text-[#a6a5a1] opacity-0 group-hover:opacity-100 transition-opacity text-xs">
                      ✎
                    </span>
                  </button>
                )}
              </div>

              {/* Active toggle */}
              <button
                onClick={() => handleToggle(industry)}
                className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus:outline-none ${
                  industry.active ? 'bg-[#575ECF]' : 'bg-white/10'
                }`}
                role="switch"
                aria-checked={!!industry.active}
                title={industry.active ? 'Deactivate' : 'Activate'}
              >
                <span
                  className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                    industry.active ? 'translate-x-4' : 'translate-x-0'
                  }`}
                />
              </button>

              {/* Delete */}
              <Btn
                variant="danger"
                size="sm"
                onClick={() => handleDelete(industry)}
                title="Delete industry"
              >
                Delete
              </Btn>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ─── Section: Lead Sources ────────────────────────────────────────────────────

const SOURCE_PALETTE = ['#3b82f6', '#1877f2', '#a855f7', '#f59e0b', '#22c55e', '#ef4444', '#06b6d4', '#ec4899', '#f97316', '#14b8a6', '#a6a5a1'];

// Colour swatch that opens the native colour picker
function ColorSwatch({ value, onChange, title = 'Change colour' }) {
  return (
    <label className="relative inline-block w-6 h-6 rounded-md cursor-pointer shrink-0 border border-white/20" style={{ backgroundColor: value }} title={title}>
      <input type="color" value={value} onChange={e => onChange(e.target.value)} className="absolute inset-0 opacity-0 cursor-pointer" />
    </label>
  );
}

function ChannelsSection() {
  return (
    <div className="bg-[#202020] border border-white/[0.08] rounded-xl p-6">
      <h2 className="text-base font-semibold text-[#e3e2e0] mb-1">Channels</h2>
      <p className="text-xs text-[#a6a5a1] mb-5">
        Where touchpoints and replies happen. Renaming a channel updates every touchpoint and reply logged on it;
        deleting one keeps the name on what's already logged. Also editable from the lead drawer (✎ next to Channel).
      </p>
      <ChannelList />
    </div>
  );
}

function LeadSourcesSection() {
  const [sources, setSources] = useState([]);
  const [loading, setLoading] = useState(true);
  const [addName, setAddName] = useState('');
  const [addColor, setAddColor] = useState(SOURCE_PALETTE[0]);
  const [renamingId, setRenamingId] = useState(null);
  const [renameValue, setRenameValue] = useState('');

  const load = useCallback(() => {
    getSources().then(setSources).catch(() => toast.error('Failed to load lead sources')).finally(() => setLoading(false));
  }, []);
  useEffect(() => { load(); }, [load]);

  const handleAdd = async () => {
    if (!addName.trim()) return;
    try {
      const created = await createSource({ name: addName.trim(), color: addColor });
      setSources(prev => [...prev, created].sort((a, b) => a.name.localeCompare(b.name)));
      setAddName('');
      setAddColor(SOURCE_PALETTE[(sources.length + 1) % SOURCE_PALETTE.length]);
      toast.success('Source added');
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to add source');
    }
  };

  const update = async (source, data, message) => {
    const prev = sources;
    setSources(list => list.map(x => (x.id === source.id ? { ...x, ...data } : x)));
    try {
      const updated = await updateSource(source.id, data);
      setSources(list => list.map(x => (x.id === source.id ? updated : x)));
      if (message) toast.success(message);
    } catch (err) {
      setSources(prev);
      toast.error(err.response?.data?.error || 'Failed to update source');
    }
  };

  // The native colour input fires on every drag step — save once the user settles
  const colorTimers = React.useRef({});
  const changeColor = (source, color) => {
    setSources(list => list.map(x => (x.id === source.id ? { ...x, color } : x)));
    clearTimeout(colorTimers.current[source.id]);
    colorTimers.current[source.id] = setTimeout(() => update(source, { color }), 400);
  };

  const commitRename = (source) => {
    const name = renameValue.trim();
    setRenamingId(null);
    if (name && name !== source.name) update(source, { name }, 'Source renamed');
  };

  const handleDelete = async (source) => {
    if (!window.confirm(`Delete source "${source.name}"?`)) return;
    try {
      await deleteSource(source.id);
      setSources(list => list.filter(x => x.id !== source.id));
      toast.success('Source deleted');
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to delete source', { duration: 6000 });
    }
  };

  return (
    <div className="bg-[#202020] border border-white/[0.08] rounded-xl p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-1">
        <h2 className="text-base font-semibold text-[#e3e2e0]">Lead Sources</h2>
        <div className="flex items-center gap-2">
          <ColorSwatch value={addColor} onChange={setAddColor} title="Colour for the new source" />
          <input
            className={inputClass + ' !w-48'}
            placeholder="New source…"
            value={addName}
            onChange={e => setAddName(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && handleAdd()}
          />
          <Btn variant="primary" onClick={handleAdd} disabled={!addName.trim()}>+ Add</Btn>
        </div>
      </div>
      <p className="text-xs text-[#a6a5a1] mb-5">
        Where leads come from. Each lead's pipeline card and table row is coloured by its source.
        Click a swatch to change the colour, a name to rename it. Sources in use can't be deleted — turn them off instead.
      </p>

      {loading ? (
        <div className="flex justify-center py-6"><Spinner /></div>
      ) : sources.length === 0 ? (
        <p className="text-sm text-[#a6a5a1] py-4 text-center">No sources yet. Add one above.</p>
      ) : (
        <ul className="divide-y divide-white/[0.04]">
          {sources.map(source => (
            <li key={source.id} className={`flex items-center gap-3 py-2.5 px-1 ${!source.active ? 'opacity-40' : ''}`}>
              <ColorSwatch value={source.color} onChange={c => changeColor(source, c)} />
              <div className="flex-1 min-w-0">
                {renamingId === source.id ? (
                  <input
                    className={inputClass}
                    value={renameValue}
                    autoFocus
                    onChange={e => setRenameValue(e.target.value)}
                    onBlur={() => commitRename(source)}
                    onKeyDown={e => {
                      if (e.key === 'Enter') commitRename(source);
                      if (e.key === 'Escape') setRenamingId(null);
                    }}
                  />
                ) : (
                  <button
                    className="text-sm text-left truncate max-w-full font-medium hover:brightness-125"
                    style={{ color: source.color }}
                    title="Click to rename"
                    onClick={() => { setRenamingId(source.id); setRenameValue(source.name); }}
                  >
                    {source.name}
                  </button>
                )}
              </div>
              <span className="text-xs text-[#a6a5a1] shrink-0">{source.lead_count} lead{source.lead_count === 1 ? '' : 's'}</span>
              <button
                onClick={() => update(source, { active: source.active ? 0 : 1 }, `${source.name} turned ${source.active ? 'off' : 'on'}`)}
                className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus:outline-none ${source.active ? 'bg-[#575ECF]' : 'bg-white/10'}`}
                role="switch"
                aria-checked={!!source.active}
                title={source.active ? 'Turn off (hidden from the lead form; existing leads keep it)' : 'Turn on'}
              >
                <span className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${source.active ? 'translate-x-4' : 'translate-x-0'}`} />
              </button>
              <Btn variant="danger" onClick={() => handleDelete(source)} title="Delete source">Delete</Btn>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ─── Section: Pipeline Stages ─────────────────────────────────────────────────

function StageTypeSelect({ value, onChange }) {
  const meta = stageTypeMeta(value);
  return (
    <select
      value={value || 'in_progress'}
      onChange={e => onChange(e.target.value)}
      title={meta?.hint}
      className="rounded-lg px-2 py-1.5 text-xs bg-[#252525] border border-white/10 focus:outline-none focus:border-[#575ECF] cursor-pointer shrink-0"
      style={{ color: meta?.color || '#e3e2e0' }}
    >
      {STAGE_TYPES.map(t => <option key={t.value} value={t.value} style={{ color: '#e3e2e0' }}>{t.label}</option>)}
    </select>
  );
}

// Leads sitting in a status with no active stage are invisible on the Kanban board —
// this lists them and moves each group into a real stage.
function OrphanedStagesPanel({ stages, orphans, onRemapped }) {
  const [targets, setTargets] = useState({});
  const [moving, setMoving] = useState(null);

  if (orphans.length === 0) return null;

  const stageOptions = stages
    .filter((s) => s.active)
    .sort((a, b) => a.order_index - b.order_index)
    .map((s) => ({ value: s.name, label: s.name }));

  const move = async (orphan) => {
    const to = targets[orphan.status];
    if (!to) return;
    setMoving(orphan.status);
    try {
      const { moved } = await remapStage(orphan.status, to);
      toast.success(`Moved ${moved} lead${moved === 1 ? '' : 's'} to "${to}"`);
      onRemapped();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to move leads');
    } finally {
      setMoving(null);
    }
  };

  return (
    <div className="mb-5 rounded-lg p-4" style={{ background: 'rgba(245,158,11,0.06)', border: '1px solid rgba(245,158,11,0.3)' }}>
      <p className="text-sm font-medium text-[#f59e0b] mb-1">⚠ Leads in stages that no longer exist</p>
      <p className="text-xs text-[#a6a5a1] mb-3">
        These leads don't appear in a pipeline column. Pick a stage for each group and move them.
      </p>
      <ul className="flex flex-col gap-2">
        {orphans.map((o) => (
          <li key={o.status} className="flex flex-wrap items-center gap-3">
            <span className="text-sm text-[#e3e2e0] flex-1 min-w-[140px]">
              {o.status}
              <span className="text-xs text-[#a6a5a1] ml-2">
                {o.count} lead{o.count === 1 ? '' : 's'}{o.inactive_stage ? ' · stage is inactive' : ''}
              </span>
            </span>
            <div className="w-56">
              <Select
                styles={selectStyles}
                placeholder="Move to…"
                options={stageOptions}
                value={stageOptions.find((opt) => opt.value === targets[o.status]) || null}
                onChange={(opt) => setTargets((t) => ({ ...t, [o.status]: opt?.value }))}
              />
            </div>
            <Btn
              variant="primary"
              onClick={() => move(o)}
              disabled={!targets[o.status] || moving === o.status}
            >
              {moving === o.status ? 'Moving…' : 'Move'}
            </Btn>
          </li>
        ))}
      </ul>
    </div>
  );
}

// Deleting a stage that has leads: pick where they go. They're merged in like a rename —
// history and dashboard cards follow, and no stage moves are logged.
function DeleteStageModal({ stage, leadCount, stages, onClose, onDeleted }) {
  const options = [...stages]
    .filter(s => s.id !== stage.id && s.active)
    .sort((a, b) => a.order_index - b.order_index);
  // Default to another stage of the same type (e.g. touchpoint → touchpoint), else the one before it
  const sameType = options.find(s => s.stage_type === stage.stage_type);
  const before = options.filter(s => s.order_index < stage.order_index).pop();
  const [target, setTarget] = useState((sameType || before || options[0])?.name || '');
  const [busy, setBusy] = useState(false);

  const confirm = async () => {
    setBusy(true);
    try {
      await deletePipelineStage(stage.id, target);
      toast.success(`"${stage.name}" deleted — ${leadCount} lead${leadCount === 1 ? '' : 's'} moved to "${target}"`);
      onDeleted();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to delete stage');
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="w-full max-w-md rounded-xl p-6 bg-[#202020] border border-white/10 shadow-2xl">
        <h3 className="text-base font-semibold text-[#e3e2e0]">Delete "{stage.name}"</h3>
        <p className="text-sm text-[#a6a5a1] mt-2">
          {leadCount} lead{leadCount === 1 ? ' is' : 's are'} in this stage. Move {leadCount === 1 ? 'it' : 'them'} to:
        </p>
        <select
          value={target}
          onChange={e => setTarget(e.target.value)}
          className={inputClass + ' mt-3'}
          style={{ colorScheme: 'dark' }}
        >
          {options.map(s => <option key={s.id} value={s.name}>{s.name}</option>)}
        </select>
        <p className="text-xs text-[#a6a5a1] mt-3">
          Their history and any dashboard cards using "{stage.name}" move over too, and they keep their days-in-stage.
        </p>
        <div className="flex justify-end gap-2 mt-5">
          <Btn variant="ghost" onClick={onClose}>Cancel</Btn>
          <Btn variant="danger" onClick={confirm} disabled={busy || !target}>
            {busy ? <Spinner /> : `Move & delete`}
          </Btn>
        </div>
      </div>
    </div>
  );
}

function PipelineStagesSection({ stages, setStages }) {
  const [newName, setNewName] = useState('');
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [editName, setEditName] = useState('');
  const [orphans, setOrphans] = useState([]);
  const [newType, setNewType] = useState('in_progress');
  const [deleting, setDeleting] = useState(null); // { stage, leadCount } when the stage has leads

  const refreshOrphans = useCallback(() => {
    getOrphanedStages().then(setOrphans).catch(() => {});
  }, []);

  useEffect(() => { refreshOrphans(); }, [refreshOrphans]);

  // Touchpoint numbers depend on every stage's type and position, so reload the whole list
  const refreshStages = () => getPipelineStages().then(setStages).catch(() => {});

  const handleAdd = async () => {
    if (!newName.trim()) return;
    setAdding(true);
    try {
      await createPipelineStage({ name: newName.trim(), stage_type: newType });
      refreshStages();
      setNewName('');
      toast.success('Stage added');
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to add stage');
    } finally {
      setAdding(false);
    }
  };

  const handleEditSave = async (stage) => {
    if (!editName.trim() || editName.trim() === stage.name) {
      setEditingId(null);
      return;
    }
    try {
      const updated = await updatePipelineStage(stage.id, { name: editName.trim() });
      setStages(prev => prev.map(s => s.id === stage.id ? updated : s));
      setEditingId(null);
      refreshOrphans();
      toast.success('Stage renamed — leads in it moved along');
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to rename stage');
    }
  };

  const handleToggleActive = async (stage) => {
    try {
      const updated = await updatePipelineStage(stage.id, { active: stage.active ? 0 : 1 });
      setStages(prev => prev.map(s => s.id === stage.id ? updated : s));
      refreshOrphans();
    } catch {
      toast.error('Failed to update stage');
    }
  };

  const handleTypeChange = async (stage, stage_type) => {
    try {
      await updatePipelineStage(stage.id, { stage_type });
      refreshStages();
      toast.success(`"${stage.name}" is now a ${stageTypeMeta(stage_type)?.label.toLowerCase()} stage`);
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to change stage type');
    }
  };

  const handleDelete = async (stage) => {
    if (!window.confirm(`Delete stage "${stage.name}"?`)) return;
    try {
      await deletePipelineStage(stage.id);
      refreshStages();
      toast.success('Stage deleted');
    } catch (err) {
      const leadCount = err.response?.data?.lead_count;
      if (err.response?.status === 409 && leadCount) setDeleting({ stage, leadCount });
      else toast.error(err.response?.data?.error || 'Failed to delete stage');
    }
  };

  const touchpointStageCount = stages.filter(s => s.stage_type === 'touchpoint').length;

  const handleMove = async (stage, direction) => {
    const sorted = [...stages].sort((a, b) => a.order_index - b.order_index);
    const idx = sorted.findIndex(s => s.id === stage.id);
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= sorted.length) return;
    const other = sorted[swapIdx];
    try {
      const [a, b] = await Promise.all([
        updatePipelineStage(stage.id, { order_index: other.order_index }),
        updatePipelineStage(other.id, { order_index: stage.order_index }),
      ]);
      setStages(prev => prev.map(s => s.id === stage.id ? a : s.id === other.id ? b : s));
      refreshStages();
    } catch {
      toast.error('Failed to reorder stages');
    }
  };

  const sorted = [...stages].sort((a, b) => a.order_index - b.order_index);

  return (
    <div className="bg-[#202020] border border-white/[0.08] rounded-xl p-6">
      <h2 className="text-base font-semibold text-[#e3e2e0] mb-1">Pipeline Stages</h2>
      <p className="text-xs text-[#a6a5a1] mb-5">
        Name stages however you like — each stage's <span className="text-[#e3e2e0]">type</span> decides how it behaves:
        touchpoint stages open the touchpoint logger (numbered in order), interested / not interested / meeting-lost
        stages ask for the lead's reply, and the dashboard metrics and overdue rules are based on types.
        Renaming moves leads along; deleting a stage in use asks where to move its leads. Use one touchpoint stage
        to keep every touchpoint in a single column — touchpoints are then numbered per lead.
      </p>
      {deleting && (
        <DeleteStageModal
          stage={deleting.stage}
          leadCount={deleting.leadCount}
          stages={stages}
          onClose={() => setDeleting(null)}
          onDeleted={() => { setDeleting(null); refreshStages(); refreshOrphans(); }}
        />
      )}

      <OrphanedStagesPanel stages={stages} orphans={orphans} onRemapped={refreshOrphans} />

      {/* Add new stage */}
      <div className="flex gap-2 mb-5">
        <input
          className={inputClass}
          value={newName}
          onChange={e => setNewName(e.target.value)}
          placeholder="New stage name…"
          onKeyDown={e => { if (e.key === 'Enter') handleAdd(); }}
        />
        <StageTypeSelect value={newType} onChange={setNewType} />
        <Btn variant="primary" size="sm" onClick={handleAdd} disabled={adding || !newName.trim()}>
          {adding ? <Spinner /> : 'Add'}
        </Btn>
      </div>

      {/* Stages list */}
      {sorted.length === 0 ? (
        <p className="text-sm text-[#a6a5a1] text-center py-4">No stages yet</p>
      ) : (
        <ul className="divide-y divide-white/[0.05]">
          {sorted.map((stage, idx) => (
            <li key={stage.id} className={`flex items-center gap-3 py-3 ${!stage.active ? 'opacity-50' : ''}`}>
              {/* Reorder buttons */}
              <div className="flex flex-col gap-0.5">
                <button
                  onClick={() => handleMove(stage, 'up')}
                  disabled={idx === 0}
                  className="text-[#a6a5a1] hover:text-[#e3e2e0] disabled:opacity-20 disabled:cursor-not-allowed text-xs leading-none"
                  title="Move up"
                >▲</button>
                <button
                  onClick={() => handleMove(stage, 'down')}
                  disabled={idx === sorted.length - 1}
                  className="text-[#a6a5a1] hover:text-[#e3e2e0] disabled:opacity-20 disabled:cursor-not-allowed text-xs leading-none"
                  title="Move down"
                >▼</button>
              </div>

              {/* Name / edit */}
              <div className="flex-1 min-w-0">
                {editingId === stage.id ? (
                  <input
                    autoFocus
                    className={inputClass + ' py-1'}
                    value={editName}
                    onChange={e => setEditName(e.target.value)}
                    onBlur={() => handleEditSave(stage)}
                    onKeyDown={e => {
                      if (e.key === 'Enter') handleEditSave(stage);
                      if (e.key === 'Escape') setEditingId(null);
                    }}
                  />
                ) : (
                  <span
                    className="text-sm text-[#e3e2e0] cursor-pointer hover:text-white"
                    onClick={() => { setEditingId(stage.id); setEditName(stage.name); }}
                    title="Click to rename"
                  >
                    {stage.name}
                  </span>
                )}
              </div>

              {stage.touchpoint_number && (
                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#14b8a6]/15 text-[#14b8a6]">
                  {touchpointStageCount > 1 ? `TP ${stage.touchpoint_number}` : 'All TPs'}
                </span>
              )}
              <StageTypeSelect value={stage.stage_type} onChange={t => handleTypeChange(stage, t)} />

              <Badge active={!!stage.active} />

              {/* Active toggle */}
              <button
                onClick={() => handleToggleActive(stage)}
                className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus:outline-none ${stage.active ? 'bg-[#575ECF]' : 'bg-white/10'}`}
                role="switch"
                aria-checked={!!stage.active}
                title={stage.active ? 'Deactivate' : 'Activate'}
              >
                <span className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${stage.active ? 'translate-x-4' : 'translate-x-0'}`} />
              </button>

              <Btn variant="danger" size="sm" onClick={() => handleDelete(stage)} title="Delete stage">
                Delete
              </Btn>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ─── Section: Lead Fields ─────────────────────────────────────────────────────

const EMPTY_FIELD_FORM = { label: '', field_type: 'short_text', options: [], width: 'half', help_text: '', required: false };

function FieldEditorModal({ field, onClose, onSaved }) {
  const isNew = !field;
  const isBuiltin = !!field?.is_builtin;
  const [form, setForm] = useState(() => field
    ? { label: field.label, field_type: field.field_type, options: field.options || [], width: field.width || 'half', help_text: field.help_text || '', required: !!field.required }
    : EMPTY_FIELD_FORM);
  const [optionInput, setOptionInput] = useState('');
  const [saving, setSaving] = useState(false);
  const hasOptions = form.field_type === 'dropdown' || form.field_type === 'multiselect';
  const removedOptions = field && hasOptions ? (field.options || []).filter(o => !form.options.includes(o)) : [];

  const addOption = () => {
    const o = optionInput.trim();
    if (o && !form.options.includes(o)) setForm(f => ({ ...f, options: [...f.options, o] }));
    setOptionInput('');
  };

  const save = async () => {
    if (!form.label.trim()) return;
    setSaving(true);
    try {
      const payload = { label: form.label.trim(), width: form.width, help_text: form.help_text, required: form.required };
      if (!isBuiltin) { payload.field_type = form.field_type; payload.options = hasOptions ? form.options : []; }
      if (isNew) await createCustomField(payload);
      else await updateCustomField(field.id, payload);
      toast.success(isNew ? 'Field added' : 'Field updated');
      onSaved();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to save field');
    } finally {
      setSaving(false);
    }
  };

  const label = (text) => <label className="block text-xs text-[#a6a5a1] mb-1 uppercase tracking-wide">{text}</label>;

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 px-4" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="bg-[#202020] border border-white/10 rounded-xl p-6 w-full max-w-md max-h-[85vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-base font-semibold text-[#e3e2e0]">{isNew ? 'New field' : `Edit "${field.label}"`}</h3>
          <button onClick={onClose} className="text-[#a6a5a1] hover:text-[#e3e2e0] text-lg leading-none">✕</button>
        </div>

        <div className="flex flex-col gap-4">
          <div>
            {label('Label')}
            <input className={inputClass} value={form.label} onChange={e => setForm(f => ({ ...f, label: e.target.value }))} placeholder="e.g. Intro Message" autoFocus />
          </div>

          <div>
            {label('Type')}
            {isBuiltin ? (
              <p className="text-sm text-[#a6a5a1]">{fieldTypeLabel(field.field_type)} <span className="text-xs">(built-in — type is fixed)</span></p>
            ) : (
              <select className={inputClass} value={form.field_type} onChange={e => setForm(f => ({ ...f, field_type: e.target.value }))}>
                {CUSTOM_FIELD_TYPES.map(t => <option key={t.value} value={t.value}>{t.icon}  {t.label}</option>)}
              </select>
            )}
            {!isNew && !isBuiltin && field.value_count > 0 && (
              <p className="text-xs text-[#a6a5a1] mt-1">{field.value_count} lead(s) have a value — only switches between text-like types are allowed.</p>
            )}
          </div>

          {hasOptions && (
            <div>
              {label('Options')}
              <div className="flex gap-2 mb-2">
                <input className={inputClass} value={optionInput} onChange={e => setOptionInput(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addOption(); } }} placeholder="Type an option and press Enter" />
                <Btn variant="primary" onClick={addOption}>Add</Btn>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {form.options.map(o => (
                  <span key={o} className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs bg-[#575ECF]/20 text-[#a5aaee]">
                    {o}
                    <button type="button" onClick={() => setForm(f => ({ ...f, options: f.options.filter(x => x !== o) }))} className="text-[#a6a5a1] hover:text-[#ef4444]">×</button>
                  </span>
                ))}
              </div>
              {removedOptions.length > 0 && (
                <p className="text-xs text-[#f59e0b] mt-2">Leads that already have {removedOptions.map(o => `"${o}"`).join(', ')} keep that value; it just can't be picked any more.</p>
              )}
            </div>
          )}

          <div>
            {label('Help text (optional)')}
            <input className={inputClass} value={form.help_text} onChange={e => setForm(f => ({ ...f, help_text: e.target.value }))} placeholder="Shown under the field" />
          </div>

          <div className="flex flex-wrap items-center gap-6">
            <div>
              {label('Width')}
              <div className="inline-flex rounded-lg border border-white/10 overflow-hidden">
                {['half', 'full'].map(w => (
                  <button key={w} type="button" onClick={() => setForm(f => ({ ...f, width: w }))}
                    className={`px-3 py-1.5 text-xs ${form.width === w ? 'bg-[#575ECF] text-white' : 'text-[#a6a5a1] hover:bg-white/5'}`}>
                    {w === 'half' ? 'Half' : 'Full'}
                  </button>
                ))}
              </div>
            </div>
            <label className={`flex items-center gap-2 text-sm text-[#e3e2e0] ${field?.locked ? 'opacity-50' : 'cursor-pointer'}`}>
              <input type="checkbox" checked={form.required} disabled={field?.locked}
                onChange={e => setForm(f => ({ ...f, required: e.target.checked }))} className="accent-[#575ECF]" />
              Required
            </label>
          </div>
        </div>

        <div className="flex justify-end gap-2 mt-6">
          <Btn variant="ghost" size="md" onClick={onClose}>Cancel</Btn>
          <Btn variant="primary" size="md" onClick={save} disabled={!form.label.trim() || saving}>
            {saving ? 'Saving…' : isNew ? 'Add field' : 'Save'}
          </Btn>
        </div>
      </div>
    </div>
  );
}

function LeadFieldsSection() {
  const [fields, setFields] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(undefined); // undefined = closed, null = new, object = edit
  const [dragId, setDragId] = useState(null);

  const load = useCallback(() => {
    return getFields({ all: '1' }).then(setFields).catch(() => toast.error('Failed to load fields')).finally(() => setLoading(false));
  }, []);
  useEffect(() => { load(); }, [load]);

  const visible = fields.filter(f => f.is_builtin || f.active);
  const archived = fields.filter(f => !f.is_builtin && !f.active);

  const saveOrder = async (ordered) => {
    setFields([...ordered, ...archived]);
    try {
      await reorderFields([...ordered, ...archived].map(f => f.id));
    } catch {
      toast.error('Failed to save order');
      load();
    }
  };

  const move = (idx, delta) => {
    const target = idx + delta;
    if (target < 0 || target >= visible.length) return;
    const next = [...visible];
    [next[idx], next[target]] = [next[target], next[idx]];
    saveOrder(next);
  };

  const dropOn = (targetId) => {
    if (!dragId || dragId === targetId) return;
    const next = visible.filter(f => f.id !== dragId);
    const insertAt = next.findIndex(f => f.id === targetId);
    next.splice(insertAt, 0, visible.find(f => f.id === dragId));
    setDragId(null);
    saveOrder(next);
  };

  const patch = async (field, data, message) => {
    try {
      await updateCustomField(field.id, data);
      toast.success(message);
      load();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to update field');
    }
  };

  const deleteForever = async (field) => {
    const n = field.value_count || 0;
    if (!window.confirm(`Permanently delete "${field.label}"${n ? ` and the values on ${n} lead(s)` : ''}? This can't be undone.`)) return;
    try {
      await deleteCustomField(field.id);
      toast.success('Field deleted');
      load();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to delete field');
    }
  };

  return (
    <div id="fields" className="bg-[#202020] border border-white/[0.08] rounded-xl p-6 scroll-mt-20">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-1">
        <h2 className="text-base font-semibold text-[#e3e2e0]">Lead Fields</h2>
        <Btn variant="primary" onClick={() => setEditing(null)}>+ Add field</Btn>
      </div>
      <p className="text-xs text-[#a6a5a1] mb-5">
        This list is the lead form, top to bottom, for everyone. Drag to reorder. Built-in fields can be renamed or hidden;
        custom fields can be archived (their values are kept) and restored.
      </p>

      {loading ? (
        <div className="flex justify-center py-6"><Spinner /></div>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {visible.map((f, idx) => (
            <li
              key={f.id}
              draggable
              onDragStart={() => setDragId(f.id)}
              onDragOver={e => e.preventDefault()}
              onDrop={() => dropOn(f.id)}
              onDragEnd={() => setDragId(null)}
              className={`flex flex-wrap items-center gap-3 rounded-lg px-3 py-2 bg-[#252525] border ${dragId === f.id ? 'border-[#575ECF]' : 'border-transparent'} ${!f.active ? 'opacity-50' : ''}`}
            >
              <span className="cursor-grab text-[#8b8a86] select-none" title="Drag to reorder">⋮⋮</span>
              <div className="flex flex-col">
                <button onClick={() => move(idx, -1)} disabled={idx === 0} className="text-[#a6a5a1] hover:text-[#e3e2e0] disabled:opacity-20 text-[10px] leading-none" title="Move up">▲</button>
                <button onClick={() => move(idx, 1)} disabled={idx === visible.length - 1} className="text-[#a6a5a1] hover:text-[#e3e2e0] disabled:opacity-20 text-[10px] leading-none" title="Move down">▼</button>
              </div>
              <div className="flex-1 min-w-[140px]">
                <span className="text-sm text-[#e3e2e0] font-medium">{f.label}</span>
                {f.required && <span className="text-[#ef4444] text-sm"> *</span>}
                <span className="block text-[11px] text-[#a6a5a1]">
                  {fieldTypeLabel(f.field_type)} · {f.width === 'full' ? 'Full width' : 'Half width'}
                  {f.is_builtin ? ' · Built-in' : ''}{!f.active ? ' · Hidden' : ''}
                </span>
              </div>
              <Btn variant="ghost" onClick={() => setEditing(f)}>Edit</Btn>
              {f.is_builtin ? (
                <Btn variant="ghost" disabled={f.locked} title={f.locked ? 'Always shown' : undefined}
                  onClick={() => patch(f, { active: f.active ? 0 : 1 }, f.active ? `"${f.label}" hidden` : `"${f.label}" shown`)}>
                  {f.active ? 'Hide' : 'Show'}
                </Btn>
              ) : (
                <Btn variant="warning" onClick={() => patch(f, { active: 0 }, `"${f.label}" archived — values kept`)}>Archive</Btn>
              )}
            </li>
          ))}
        </ul>
      )}

      {archived.length > 0 && (
        <div className="mt-6">
          <p className="text-xs font-medium text-[#a6a5a1] uppercase tracking-wide mb-2">Archived</p>
          <ul className="flex flex-col gap-1.5">
            {archived.map(f => (
              <li key={f.id} className="flex flex-wrap items-center gap-3 rounded-lg px-3 py-2 bg-[#1e1e1e]">
                <div className="flex-1 min-w-[140px]">
                  <span className="text-sm text-[#a6a5a1]">{f.label}</span>
                  <span className="block text-[11px] text-[#8b8a86]">{fieldTypeLabel(f.field_type)} · {f.value_count || 0} lead(s) with a value</span>
                </div>
                <Btn variant="ghost" onClick={() => patch(f, { active: 1 }, `"${f.label}" restored`)}>Restore</Btn>
                <Btn variant="danger" onClick={() => deleteForever(f)}>Delete forever</Btn>
              </li>
            ))}
          </ul>
        </div>
      )}

      {editing !== undefined && (
        <FieldEditorModal
          field={editing}
          onClose={() => setEditing(undefined)}
          onSaved={() => { setEditing(undefined); load(); }}
        />
      )}
    </div>
  );
}

// ─── Section: Settings ────────────────────────────────────────────────────────

function SettingsSection({ settings, setSettings }) {
  const [maxTp, setMaxTp] = useState(settings.max_touchpoints || '5');
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    const val = parseInt(maxTp);
    if (isNaN(val) || val < 1 || val > 20) {
      toast.error('Max touchpoints must be between 1 and 20');
      return;
    }
    setSaving(true);
    try {
      const updated = await updateSettings({ max_touchpoints: val });
      setSettings(updated);
      toast.success('Settings saved');
    } catch {
      toast.error('Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-[#202020] border border-white/[0.08] rounded-xl p-6">
      <h2 className="text-base font-semibold text-[#e3e2e0] mb-5">Settings</h2>
      <div className="flex items-center gap-4">
        <div className="flex-1">
          <label className="block text-sm text-[#a6a5a1] mb-1">Max touchpoints per lead</label>
          <p className="text-xs text-[#8b8a86] mb-2">Controls how many touchpoint sections appear per lead (1–20)</p>
          <input
            type="number"
            min="1"
            max="20"
            className={inputClass}
            value={maxTp}
            onChange={e => setMaxTp(e.target.value)}
            style={{ maxWidth: '120px' }}
          />
        </div>
        <div className="self-end">
          <Btn variant="primary" size="md" onClick={handleSave} disabled={saving}>
            {saving ? <Spinner /> : 'Save'}
          </Btn>
        </div>
      </div>
    </div>
  );
}

// ─── Page root ────────────────────────────────────────────────────────────────

function daysLeft(deletedAt) {
  const del = new Date(deletedAt);
  const expiry = new Date(del.getTime() + 7 * 24 * 60 * 60 * 1000);
  return Math.max(0, Math.ceil((expiry - Date.now()) / (1000 * 60 * 60 * 24)));
}

function LeadsTrashSection() {
  const [leads, setLeads] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getTrashLeads().then(d => setLeads(d.leads || [])).catch(() => {}).finally(() => setLoading(false));
  }, []);

  const restore = async (lead) => {
    try {
      await restoreTrashLead(lead.id);
      setLeads(prev => prev.filter(l => l.id !== lead.id));
      toast.success(`"${leadTitle(lead)}" restored`);
    } catch { toast.error('Failed to restore'); }
  };

  const deletePermanent = async (lead) => {
    if (!window.confirm(`Permanently delete "${leadTitle(lead)}"? This cannot be undone.`)) return;
    try {
      await permanentDeleteLead(lead.id);
      setLeads(prev => prev.filter(l => l.id !== lead.id));
      toast.success('Permanently deleted');
    } catch { toast.error('Failed to delete'); }
  };

  return (
    <div className="bg-[#202020] border border-white/[0.08] rounded-xl overflow-hidden">
      <div className="flex items-center justify-between px-6 py-4" style={{ borderBottom: '1px solid rgba(255,255,255,0.06)', background: '#1e1e1e' }}>
        <div>
          <h2 className="text-sm font-semibold text-[#e3e2e0]">🗑 Leads Trash</h2>
          <p className="text-xs text-[#a6a5a1] mt-0.5">Deleted leads are permanently removed after 7 days.</p>
        </div>
        <span className="text-xs font-medium px-2 py-1 rounded-full" style={{ background: leads.length ? 'rgba(239,68,68,0.1)' : 'rgba(255,255,255,0.05)', color: leads.length ? '#ef4444' : '#8b8a86' }}>{leads.length} item{leads.length !== 1 ? 's' : ''}</span>
      </div>
      {loading ? (
        <div className="px-6 py-6 text-sm text-[#a6a5a1]">Loading…</div>
      ) : leads.length === 0 ? (
        <div className="px-6 py-8 text-sm text-center text-[#8b8a86]">No deleted leads</div>
      ) : (
        <div>
          {leads.map(lead => {
            const days = daysLeft(lead.deleted_at);
            return (
              <div key={lead.id} className="flex items-center gap-4 px-6 py-3" style={{ borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <p className="text-sm font-medium text-[#e3e2e0]">{leadTitle(lead)}</p>
                  <p className="text-xs text-[#a6a5a1]">{lead.contact_name || ''}{lead.specialist_name ? ` · ${lead.specialist_name}` : ''} · {lead.status}</p>
                </div>
                <span className="text-xs font-medium px-2 py-0.5 rounded-full flex-shrink-0" style={{ background: days <= 2 ? 'rgba(239,68,68,0.12)' : 'rgba(245,158,11,0.1)', color: days <= 2 ? '#ef4444' : '#f59e0b' }}>{days === 0 ? 'Expiring today' : `${days}d left`}</span>
                <button onClick={() => restore(lead)} className="text-xs font-medium px-3 py-1.5 rounded-lg transition-all" style={{ background: 'rgba(87,94,207,0.12)', border: '1px solid rgba(87,94,207,0.3)', color: '#a5aaee' }} onMouseEnter={e => e.currentTarget.style.background = 'rgba(87,94,207,0.2)'} onMouseLeave={e => e.currentTarget.style.background = 'rgba(87,94,207,0.12)'}>Restore</button>
                <button onClick={() => deletePermanent(lead)} className="text-xs font-medium px-3 py-1.5 rounded-lg transition-all" style={{ background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.25)', color: '#ef4444' }} onMouseEnter={e => e.currentTarget.style.background = 'rgba(239,68,68,0.18)'} onMouseLeave={e => e.currentTarget.style.background = 'rgba(239,68,68,0.08)'}>Delete forever</button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function OutreachAdmin() {
  const [specialists, setSpecialists] = useState([]);
  const [industries, setIndustries] = useState([]);
  const [stages, setStages] = useState([]);
  const [settings, setSettings] = useState({ max_touchpoints: '5' });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [specs, inds, stgs, setts] = await Promise.all([getSpecialists(), getIndustries(), getPipelineStages(), getSettings()]);
      setSpecialists(specs || []);
      setIndustries(inds || []);
      setStages(stgs || []);
      setSettings(setts || { max_touchpoints: '5' });
    } catch (err) {
      setLoadError('Failed to load admin data. Please try again.');
      toast.error('Failed to load admin data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Deep link from the lead drawer's "Edit fields" (#fields) once sections have rendered
  useEffect(() => {
    if (loading || !window.location.hash) return;
    const t = setTimeout(() => document.querySelector(window.location.hash)?.scrollIntoView({ behavior: 'smooth' }), 300);
    return () => clearTimeout(t);
  }, [loading]);

  return (
    <div className="min-h-screen bg-[#191919] text-[#e3e2e0]">
      <div className="max-w-4xl mx-auto px-6 py-8">
        {/* Breadcrumb */}
        <nav className="flex items-center gap-2 text-sm text-[#a6a5a1] mb-6">
          <Link
            to="/outreach/pipeline"
            className="hover:text-[#e3e2e0] transition-colors"
          >
            Cold Reach Out
          </Link>
          <span className="text-white/20">/</span>
          <span className="text-[#e3e2e0] font-medium">Admin</span>
        </nav>

        {/* Page header */}
        <div className="mb-8">
          <h1 className="text-2xl font-bold text-[#e3e2e0] tracking-tight">
            Outreach Admin
          </h1>
          <p className="text-sm text-[#a6a5a1] mt-1">
            Manage specialists, industries, lead sources, pipeline stages, lead fields and settings.
          </p>
        </div>

        {/* Loading state */}
        {loading ? (
          <div className="flex flex-col items-center justify-center py-24 gap-3">
            <Spinner />
            <p className="text-sm text-[#a6a5a1]">Loading admin data…</p>
          </div>
        ) : loadError ? (
          <div className="bg-[#202020] border border-white/[0.08] rounded-xl p-8 text-center">
            <p className="text-sm text-[#ef4444] mb-4">{loadError}</p>
            <Btn variant="ghost" size="md" onClick={fetchData}>
              Retry
            </Btn>
          </div>
        ) : (
          <div className="flex flex-col gap-6">
            <SpecialistsSection
              specialists={specialists}
              setSpecialists={setSpecialists}
            />
            <IndustriesSection
              industries={industries}
              setIndustries={setIndustries}
            />
            <LeadSourcesSection />
            <ChannelsSection />
            <PipelineStagesSection
              stages={stages}
              setStages={setStages}
            />
            <LeadFieldsSection />
            <SettingsSection
              settings={settings}
              setSettings={setSettings}
            />
            <LeadsTrashSection />
          </div>
        )}
      </div>
    </div>
  );
}
