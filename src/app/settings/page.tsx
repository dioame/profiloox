'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  SlidersHorizontal,
  Plus,
  Trash2,
  Pencil,
  ArrowUp,
  ArrowDown,
  Save,
  RotateCcw,
  ClipboardPaste,
  Copy,
  Download,
  Lock,
  CheckCircle2,
  X,
  Cable,
  LayoutTemplate,
  AlertTriangle,
  Link2
} from 'lucide-react';
import Notification, { ToastMessage } from '@/components/Notification';
import ConnectionSettingsPanel from '@/components/settings/ConnectionSettings';
import DangerSettingsPanel from '@/components/settings/DangerSettings';
import AccessSettingsPanel from '@/components/settings/AccessSettings';
import { SurveyTemplate, TemplateField, TemplateFieldType } from '@/types';
import { createDefaultTemplate, FIELD_TYPES } from '@/constants/template';
import {
  clampSpan,
  loadTemplate,
  makeFieldKey,
  mergeFields,
  parseFieldsInput,
  parseKeyList,
  removeFieldsByKeys,
  saveTemplate,
  sectionsOf,
  templateToCsv,
  templateToJson
} from '@/lib/template';

type SettingsTab = 'template' | 'connection' | 'access' | 'danger';

interface FieldFormState {
  label: string;
  key: string;
  type: TemplateFieldType;
  section: string;
  required: boolean;
  span: number;
  placeholder: string;
  optionsText: string;
}

type ImportMode = 'merge' | 'replace' | 'remove';

const blankFieldForm = (section: string): FieldFormState => ({
  label: '',
  key: '',
  type: 'text',
  section,
  required: false,
  span: 6,
  placeholder: '',
  optionsText: ''
});

const JSON_EXAMPLE = `[
  { "label": "Barangay", "type": "text", "section": "Beneficiary Information", "required": true },
  { "label": "Household Size", "type": "number", "section": "Beneficiary Information" },
  { "label": "Payout Preference", "type": "select", "options": "Cash | Bank transfer | E-wallet" }
]`;

const CSV_EXAMPLE = `label,type,section,required,options
Barangay,text,Beneficiary Information,yes,
Household Size,number,Beneficiary Information,no,
Payout Preference,select,Financial Service Provider,no,Cash | Bank transfer | E-wallet`;

export default function SettingsPage() {
  const [activeTab, setActiveTab] = useState<SettingsTab>('template');
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [draft, setDraft] = useState<SurveyTemplate | null>(null);
  const [savedSnapshot, setSavedSnapshot] = useState<string>('');
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [fieldForm, setFieldForm] = useState<FieldFormState>(blankFieldForm(''));
  const [importText, setImportText] = useState<string>('');
  const [importMode, setImportMode] = useState<ImportMode>('merge');
  const [importNotes, setImportNotes] = useState<string[]>([]);

  useEffect(() => {
    const active = loadTemplate();
    setDraft(active);
    setSavedSnapshot(JSON.stringify(active.fields));
    setFieldForm(blankFieldForm(active.fields[0]?.section || 'Survey Details'));
  }, []);

  const addToast = (type: 'success' | 'error' | 'info', message: string) => {
    const id = `${Date.now()}-${Math.random()}`;
    setToasts((prev) => [...prev, { id, type, message }]);
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 4500);
  };

  const sections = useMemo(() => (draft ? sectionsOf(draft.fields) : []), [draft]);
  const isDirty = draft ? JSON.stringify(draft.fields) !== savedSnapshot : false;

  const updateFields = (fields: TemplateField[]) => {
    setDraft((prev) => (prev ? { ...prev, fields } : prev));
  };

  const resetFieldForm = () => {
    setEditingKey(null);
    setFieldForm(blankFieldForm(sections[0] || 'Survey Details'));
  };

  const handleSubmitField = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft) return;

    const label = fieldForm.label.trim();
    if (!label) {
      addToast('error', 'Please write the question label first.');
      return;
    }

    const options = fieldForm.optionsText
      .split(/\r?\n|\|/)
      .map((option) => option.trim())
      .filter(Boolean);

    if (fieldForm.type === 'select' && options.length === 0) {
      addToast('error', 'A choices list needs at least one choice.');
      return;
    }

    const section = fieldForm.section.trim() || 'Survey Details';

    if (editingKey) {
      const fields = draft.fields.map((field) => {
        if (field.key !== editingKey) return field;
        return {
          ...field,
          label: field.locked ? field.label : label,
          type: field.locked ? field.type : fieldForm.type,
          section,
          required: fieldForm.required,
          span: clampSpan(fieldForm.span),
          placeholder: fieldForm.placeholder.trim() || undefined,
          options: fieldForm.type === 'select' ? options : undefined,
          searchable: fieldForm.type === 'select' && options.length > 8 ? true : undefined
        };
      });
      updateFields(fields);
      addToast('success', `"${label}" was updated. Remember to save the template.`);
      resetFieldForm();
      return;
    }

    const takenKeys = draft.fields.map((field) => field.key);
    const key = makeFieldKey(fieldForm.key.trim() || label, takenKeys);

    const newField: TemplateField = {
      key,
      label,
      type: fieldForm.type,
      section,
      required: fieldForm.required,
      span: clampSpan(fieldForm.span),
      placeholder: fieldForm.placeholder.trim() || undefined,
      options: fieldForm.type === 'select' ? options : undefined,
      searchable: fieldForm.type === 'select' && options.length > 8 ? true : undefined
    };

    updateFields([...draft.fields, newField]);
    addToast('success', `"${label}" was added. Remember to save the template.`);
    resetFieldForm();
  };

  const handleEditField = (field: TemplateField) => {
    setEditingKey(field.key);
    setFieldForm({
      label: field.label,
      key: field.key,
      type: field.type,
      section: field.section,
      required: Boolean(field.required),
      span: field.span ?? 6,
      placeholder: field.placeholder ?? '',
      optionsText: (field.options ?? []).join('\n')
    });
    if (typeof window !== 'undefined') {
      document.getElementById('field-editor')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  const handleDeleteField = (field: TemplateField) => {
    if (!draft) return;
    if (field.locked) {
      addToast('error', `"${field.label}" is a built-in question and cannot be removed.`);
      return;
    }
    updateFields(draft.fields.filter((item) => item.key !== field.key));
    if (editingKey === field.key) resetFieldForm();
    addToast('info', `"${field.label}" was removed from the form.`);
  };

  const handleMoveField = (index: number, direction: -1 | 1) => {
    if (!draft) return;
    const target = index + direction;
    if (target < 0 || target >= draft.fields.length) return;
    const fields = [...draft.fields];
    [fields[index], fields[target]] = [fields[target], fields[index]];
    updateFields(fields);
  };

  const handleToggleRequired = (field: TemplateField) => {
    if (!draft) return;
    updateFields(
      draft.fields.map((item) => (item.key === field.key ? { ...item, required: !item.required } : item))
    );
  };

  const handleApplyImport = () => {
    if (!draft) return;
    const notes: string[] = [];

    if (importMode === 'remove') {
      const keys = parseKeyList(importText);
      if (keys.length === 0) {
        addToast('error', 'Paste the question labels or field names you want to remove.');
        return;
      }
      const { fields, removed, skipped } = removeFieldsByKeys(draft.fields, keys);
      updateFields(fields);
      if (removed.length > 0) notes.push(`Removed: ${removed.join(', ')}`);
      if (skipped.length > 0) notes.push(`Kept built-in questions: ${skipped.join(', ')}`);
      if (removed.length === 0) notes.push('Nothing matched what you pasted.');
      setImportNotes(notes);
      addToast(removed.length > 0 ? 'success' : 'info', notes[0]);
      return;
    }

    const taken = importMode === 'replace' ? [] : draft.fields.map((field) => field.key);
    const result = parseFieldsInput(importText, taken);

    if (result.fields.length === 0) {
      setImportNotes(result.errors);
      addToast('error', result.errors[0] || 'Nothing could be read from what you pasted.');
      return;
    }

    if (importMode === 'replace') {
      updateFields(result.fields);
      notes.push(`Replaced the form with ${result.fields.length} question(s) from the pasted ${result.format.toUpperCase()}.`);
    } else {
      const { fields, added, updated } = mergeFields(draft.fields, result.fields);
      updateFields(fields);
      notes.push(`Added ${added} new question(s) and updated ${updated} existing one(s).`);
    }

    notes.push(...result.errors);
    setImportNotes(notes);
    addToast('success', notes[0]);
  };

  const handleSaveTemplate = async () => {
    if (!draft) return;
    const stamped = saveTemplate(draft);
    setDraft(stamped);
    setSavedSnapshot(JSON.stringify(stamped.fields));
    try {
      const res = await fetch('/api/template/active', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(stamped)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        addToast(
          'info',
          'Template saved on this device. Cloud copy for shared links could not be updated.'
        );
        return;
      }
      addToast(
        'success',
        'Form template saved. Shared-link devices will download these questions for offline use.'
      );
    } catch {
      addToast(
        'info',
        'Template saved on this device. Cloud copy for shared links could not be updated.'
      );
    }
  };

  const handleDiscardChanges = () => {
    const active = loadTemplate();
    setDraft(active);
    setSavedSnapshot(JSON.stringify(active.fields));
    resetFieldForm();
    setImportNotes([]);
    addToast('info', 'Unsaved changes were discarded.');
  };

  const handleResetToDefault = () => {
    const fresh = createDefaultTemplate();
    setDraft(fresh);
    resetFieldForm();
    setImportNotes([]);
    addToast('info', 'The standard question set was restored. Save to keep it.');
  };

  const copyToClipboard = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      addToast('success', `${label} copied.`);
    } catch {
      addToast('error', `Could not copy the ${label.toLowerCase()}. Select the text and copy manually.`);
    }
  };

  const handleDownloadTemplate = () => {
    if (!draft) return;
    const blob = new Blob([templateToJson(draft)], { type: 'application/json;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `survey-template-${new Date().toISOString().slice(0, 10)}.json`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    addToast('success', 'Template file downloaded.');
  };

  if (!draft) {
    return (
      <div className="glass-panel panel">
        <p style={{ color: 'var(--text-secondary)' }}>Opening settings...</p>
      </div>
    );
  }

  const editingField = editingKey ? draft.fields.find((field) => field.key === editingKey) : undefined;

  return (
    <div>
      <Notification toasts={toasts} onDismiss={(id) => setToasts((t) => t.filter((item) => item.id !== id))} />

      <div className="settings-tabs" role="tablist" aria-label="Settings sections">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'template'}
          className={`settings-tab ${activeTab === 'template' ? 'active' : ''}`}
          onClick={() => setActiveTab('template')}
        >
          <LayoutTemplate size={14} />
          <span>Template</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'connection'}
          className={`settings-tab ${activeTab === 'connection' ? 'active' : ''}`}
          onClick={() => setActiveTab('connection')}
        >
          <Cable size={14} />
          <span>Connection</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'access'}
          className={`settings-tab ${activeTab === 'access' ? 'active' : ''}`}
          onClick={() => setActiveTab('access')}
        >
          <Link2 size={14} />
          <span>Access</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'danger'}
          className={`settings-tab settings-tab-danger ${activeTab === 'danger' ? 'active' : ''}`}
          onClick={() => setActiveTab('danger')}
        >
          <AlertTriangle size={14} />
          <span>Danger</span>
        </button>
      </div>

      {activeTab === 'connection' ? (
        <ConnectionSettingsPanel addToast={addToast} />
      ) : activeTab === 'access' ? (
        <AccessSettingsPanel addToast={addToast} />
      ) : activeTab === 'danger' ? (
        <DangerSettingsPanel addToast={addToast} />
      ) : (
        <>
      <div className="glass-panel page-header" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.65rem' }}>
          <div>
            <h1 className="page-title">
              <SlidersHorizontal size={18} style={{ color: 'var(--accent-blue)' }} />
              Form template
            </h1>
            <p className="page-subtitle">
              Edit the{' '}
              <Link href="/survey" style={{ color: 'var(--accent-blue)', fontWeight: 600 }}>
                survey form
              </Link>{' '}
              questions. Save template only — new fields need no table update.
            </p>
          </div>

          <div className="toolbar">
            {isDirty ? (
              <span className="badge-offline">Unsaved</span>
            ) : (
              <span className="badge-online">
                <CheckCircle2 size={12} /> Saved
              </span>
            )}

            {isDirty && (
              <button onClick={handleDiscardChanges} className="btn btn-secondary">
                <X size={14} />
                <span>Discard</span>
              </button>
            )}

            <button onClick={handleSaveTemplate} disabled={!isDirty} className="btn btn-primary">
              <Save size={14} />
              <span>Save Template</span>
            </button>
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            gap: '1rem',
            flexWrap: 'wrap',
            marginTop: '0.65rem',
            paddingTop: '0.65rem',
            borderTop: '1px solid var(--border-subtle)',
            fontSize: '0.75rem',
            color: 'var(--text-secondary)'
          }}
        >
          <span>
            <strong style={{ color: 'var(--text-primary)' }}>{draft.fields.length}</strong> questions
          </span>
          <span>
            <strong style={{ color: 'var(--text-primary)' }}>{sections.length}</strong> parts
          </span>
          <span>
            Saved:{' '}
            <strong style={{ color: 'var(--text-primary)' }}>
              {new Date(draft.updated_at).toLocaleString()}
            </strong>
          </span>
        </div>
      </div>

      {/* Question list */}
      <div className="glass-panel panel">
        <h2 style={{ fontSize: '0.95rem', marginBottom: '0.65rem' }}>Survey Questions</h2>

        <div className="table-responsive">
          <table className="data-table">
            <thead>
              <tr>
                <th style={{ width: '90px' }}>Order</th>
                <th>Question</th>
                <th>Field Name</th>
                <th>Answer Type</th>
                <th>Part</th>
                <th>Width</th>
                <th>Required</th>
                <th>Choices</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {draft.fields.length === 0 ? (
                <tr>
                  <td colSpan={9} style={{ textAlign: 'center', padding: '2.5rem', color: 'var(--text-secondary)' }}>
                    No questions yet. Add one below or paste a list.
                  </td>
                </tr>
              ) : (
                draft.fields.map((field, index) => (
                  <tr key={field.key}>
                    <td>
                      <div style={{ display: 'flex', gap: '0.25rem' }}>
                        <button
                          onClick={() => handleMoveField(index, -1)}
                          disabled={index === 0}
                          className="btn btn-secondary btn-icon"
                          title="Move up"
                        >
                          <ArrowUp size={12} />
                        </button>
                        <button
                          onClick={() => handleMoveField(index, 1)}
                          disabled={index === draft.fields.length - 1}
                          className="btn btn-secondary btn-icon"
                          title="Move down"
                        >
                          <ArrowDown size={12} />
                        </button>
                      </div>
                    </td>
                    <td style={{ fontWeight: 600 }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
                        {field.locked && <Lock size={12} style={{ color: 'var(--text-muted)' }} />}
                        {field.label}
                      </span>
                    </td>
                    <td style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>{field.key}</td>
                    <td>{FIELD_TYPES.find((type) => type.value === field.type)?.label || field.type}</td>
                    <td>{field.section}</td>
                    <td>{field.span ?? 6}/12</td>
                    <td>
                      <button
                        onClick={() => handleToggleRequired(field)}
                        className={field.required ? 'badge-online' : 'badge-offline'}
                        style={{ border: 'none', cursor: 'pointer', fontSize: '0.75rem' }}
                        title="Tap to switch"
                      >
                        {field.required ? 'Required' : 'Optional'}
                      </button>
                    </td>
                    <td style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
                      {field.options?.length ? `${field.options.length} choices` : '—'}
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: '0.4rem' }}>
                        <button
                          onClick={() => handleEditField(field)}
                          className="btn btn-secondary btn-icon"
                          title="Edit this question"
                        >
                          <Pencil size={13} />
                        </button>
                        <button
                          onClick={() => handleDeleteField(field)}
                          disabled={field.locked}
                          className="btn btn-secondary btn-icon"
                          style={{ color: 'var(--accent-rose)' }}
                          title={field.locked ? 'Built-in question' : 'Remove this question'}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Manual add / edit */}
      <div id="field-editor" className="glass-panel panel">
        <h2 style={{ fontSize: '0.95rem', marginBottom: '0.2rem' }}>
          {editingField ? `Edit: ${editingField.label}` : 'Add question'}
        </h2>
        <p className="page-subtitle" style={{ marginBottom: '0.75rem' }}>
          Field name is created from the label for exports.
        </p>

        <form onSubmit={handleSubmitField}>
          <div className="form-grid">
            <div className="form-group col-6">
              <label className="form-label">
                Question Label <span className="required">*</span>
              </label>
              <input
                type="text"
                value={fieldForm.label}
                onChange={(e) => setFieldForm((prev) => ({ ...prev, label: e.target.value }))}
                placeholder="e.g. Barangay"
                className="form-input"
                disabled={Boolean(editingField?.locked)}
              />
            </div>

            <div className="form-group col-6">
              <label className="form-label">Field Name (optional)</label>
              <input
                type="text"
                value={fieldForm.key}
                onChange={(e) => setFieldForm((prev) => ({ ...prev, key: e.target.value }))}
                placeholder="Leave blank to create it automatically"
                className="form-input"
                disabled={Boolean(editingField)}
              />
            </div>

            <div className="form-group col-4">
              <label className="form-label">Answer Type</label>
              <select
                value={fieldForm.type}
                onChange={(e) =>
                  setFieldForm((prev) => ({ ...prev, type: e.target.value as TemplateFieldType }))
                }
                className="form-select"
                disabled={Boolean(editingField?.locked)}
              >
                {FIELD_TYPES.map((type) => (
                  <option key={type.value} value={type.value}>
                    {type.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group col-4">
              <label className="form-label">Part of the Form</label>
              <input
                type="text"
                list="section-options"
                value={fieldForm.section}
                onChange={(e) => setFieldForm((prev) => ({ ...prev, section: e.target.value }))}
                placeholder="e.g. Beneficiary Information"
                className="form-input"
              />
              <datalist id="section-options">
                {sections.map((section) => (
                  <option key={section} value={section} />
                ))}
              </datalist>
            </div>

            <div className="form-group col-2">
              <label className="form-label">Width (of 12)</label>
              <input
                type="number"
                min={1}
                max={12}
                value={fieldForm.span}
                onChange={(e) => setFieldForm((prev) => ({ ...prev, span: Number(e.target.value) }))}
                className="form-input"
              />
            </div>

            <div className="form-group col-2">
              <label className="form-label">Answer Needed</label>
              <select
                value={fieldForm.required ? 'yes' : 'no'}
                onChange={(e) => setFieldForm((prev) => ({ ...prev, required: e.target.value === 'yes' }))}
                className="form-select"
              >
                <option value="no">Optional</option>
                <option value="yes">Required</option>
              </select>
            </div>

            <div className="form-group col-6">
              <label className="form-label">Hint Text</label>
              <input
                type="text"
                value={fieldForm.placeholder}
                onChange={(e) => setFieldForm((prev) => ({ ...prev, placeholder: e.target.value }))}
                placeholder="Shown inside the empty box"
                className="form-input"
              />
            </div>

            {fieldForm.type === 'select' && (
              <div className="form-group col-6">
                <label className="form-label">
                  Choices <span className="required">*</span>
                </label>
                <textarea
                  rows={3}
                  value={fieldForm.optionsText}
                  onChange={(e) => setFieldForm((prev) => ({ ...prev, optionsText: e.target.value }))}
                  placeholder={'One choice per line, or separate with |'}
                  className="form-textarea"
                />
              </div>
            )}
          </div>

          <div className="form-actions">
            {editingField && (
              <button type="button" onClick={resetFieldForm} className="btn btn-secondary">
                <X size={14} />
                <span>Cancel</span>
              </button>
            )}
            <button type="submit" className="btn btn-primary">
              <Plus size={14} />
              <span>{editingField ? 'Update' : 'Add Question'}</span>
            </button>
          </div>
        </form>
      </div>

      {/* Paste JSON / CSV */}
      <div className="glass-panel panel">
        <h2 style={{ fontSize: '0.95rem', marginBottom: '0.2rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
          <ClipboardPaste size={15} style={{ color: 'var(--accent-blue)' }} />
          Paste questions (JSON / CSV)
        </h2>
        <p className="page-subtitle" style={{ marginBottom: '0.75rem' }}>
          Paste a list, choose add/update, replace, or remove, then apply.
        </p>

        <div className="form-grid">
          <div className="form-group col-4">
            <label className="form-label">What to do</label>
            <select
              value={importMode}
              onChange={(e) => setImportMode(e.target.value as ImportMode)}
              className="form-select"
            >
              <option value="merge">Add / update questions</option>
              <option value="replace">Replace all questions</option>
              <option value="remove">Remove listed questions</option>
            </select>
          </div>

          <div className="form-group col-8">
            <label className="form-label">Accepted columns</label>
            <p
              style={{
                fontSize: '0.8rem',
                color: 'var(--text-secondary)',
                background: 'var(--bg-card-hover)',
                border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-sm)',
                padding: '0.6rem 0.75rem',
                margin: 0
              }}
            >
              {importMode === 'remove'
                ? 'Paste one question label or field name per line.'
                : 'label, key, type, section, required, span, placeholder, options — only label is needed.'}
            </p>
          </div>

          <div className="form-group col-12">
            <label className="form-label">Pasted list</label>
            <textarea
                rows={5}
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              placeholder={importMode === 'remove' ? 'Barangay\nHousehold Size' : `${JSON_EXAMPLE}\n\nor\n\n${CSV_EXAMPLE}`}
              className="form-textarea"
              style={{ fontFamily: 'var(--font-mono, monospace)', fontSize: '0.825rem' }}
            />
          </div>
        </div>

        {importNotes.length > 0 && (
          <ul
            style={{
              listStyle: 'none',
              margin: '0 0 1rem',
              padding: '0.75rem 1rem',
              background: 'var(--bg-card-hover)',
              border: '1px solid var(--border-subtle)',
              borderRadius: 'var(--radius-sm)',
              fontSize: '0.85rem',
              color: 'var(--text-secondary)'
            }}
          >
            {importNotes.map((note, index) => (
              <li key={index}>• {note}</li>
            ))}
          </ul>
        )}

        <div className="form-actions">
          <button
            type="button"
            onClick={() => {
              setImportText(importMode === 'remove' ? '' : JSON_EXAMPLE);
              setImportNotes([]);
            }}
            className="btn btn-secondary"
          >
            <span>Insert Example</span>
          </button>
          <button type="button" onClick={handleApplyImport} className="btn btn-primary">
            <ClipboardPaste size={14} />
            <span>Apply</span>
          </button>
        </div>
      </div>

      <div className="glass-panel panel">
        <h2 style={{ fontSize: '0.95rem', marginBottom: '0.2rem' }}>Share / restore</h2>
        <p className="page-subtitle" style={{ marginBottom: '0.65rem' }}>
          Copy the template to other devices so encoders use the same questions.
        </p>

        <div className="toolbar">
          <button onClick={() => copyToClipboard(templateToJson(draft), 'JSON list')} className="btn btn-secondary">
            <Copy size={14} />
            <span>JSON</span>
          </button>
          <button onClick={() => copyToClipboard(templateToCsv(draft), 'CSV list')} className="btn btn-secondary">
            <Copy size={14} />
            <span>CSV</span>
          </button>
          <button onClick={handleDownloadTemplate} className="btn btn-secondary">
            <Download size={14} />
            <span>Download</span>
          </button>
          <button onClick={handleResetToDefault} className="btn btn-secondary" style={{ color: 'var(--accent-amber)' }}>
            <RotateCcw size={14} />
            <span>Restore Default</span>
          </button>
        </div>
      </div>

      <div className="glass-panel page-header" style={{ marginTop: '0.85rem', marginBottom: 0 }}>
        <span className="page-subtitle">
          {isDirty
            ? 'Unsaved — surveys still use the old questions until you save.'
            : 'Saved — new surveys use these questions.'}
        </span>

        <div className="toolbar">
          {isDirty && (
            <button onClick={handleDiscardChanges} className="btn btn-secondary">
              <X size={14} />
              <span>Discard</span>
            </button>
          )}
          <button onClick={handleSaveTemplate} disabled={!isDirty} className="btn btn-primary">
            <Save size={14} />
            <span>Save Template</span>
          </button>
        </div>
      </div>
        </>
      )}
    </div>
  );
}
