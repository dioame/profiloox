'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Save,
  Smartphone,
  Wifi,
  WifiOff
} from 'lucide-react';
import Notification, { ToastMessage } from '@/components/Notification';
import SurveyFieldInput from '@/components/SurveyFieldInput';
import { SurveyTemplate } from '@/types';
import { loadTemplate, saveTemplate, sectionsOf } from '@/lib/template';
import {
  buildBlankForm,
  generateRecordId,
  saveSurveyRecord,
  validateRequiredFields
} from '@/lib/surveyForm';

export default function MobileSurveyPage() {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isOnline, setIsOnline] = useState(true);
  const [template, setTemplate] = useState<SurveyTemplate | null>(null);
  const [formData, setFormData] = useState<Record<string, string>>({});
  const [openSection, setOpenSection] = useState(0);
  const [savedFlash, setSavedFlash] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    const boot = async () => {
      const params = new URLSearchParams(window.location.search);
      const code = params.get('t')?.trim();

      if (code && navigator.onLine) {
        try {
          const res = await fetch(`/api/template?code=${encodeURIComponent(code)}`);
          const data = await res.json();
          if (!cancelled && data.success && data.template) {
            setTemplate(data.template);
            setFormData(buildBlankForm(data.template));
            saveTemplate(data.template);
            return;
          }
        } catch {
          /* fall through to local template */
        }
      }

      if (!cancelled) {
        const active = loadTemplate();
        setTemplate(active);
        setFormData(buildBlankForm(active));
      }
    };

    boot();
    setIsOnline(navigator.onLine);
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      cancelled = true;
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const sections = useMemo(() => (template ? sectionsOf(template.fields) : []), [template]);

  const answeredCount = useMemo(() => {
    if (!template) return 0;
    return template.fields.filter((field) => {
      if (field.readOnly) return true;
      return String(formData[field.key] ?? '').trim() !== '';
    }).length;
  }, [template, formData]);

  const addToast = (type: 'success' | 'error' | 'info', message: string) => {
    const id = `${Date.now()}`;
    setToasts((prev) => [...prev, { id, type, message }]);
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 4000);
  };

  const setValue = (key: string, value: string) => {
    setFormData((prev) => ({ ...prev, [key]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!template) return;

    const missing = validateRequiredFields(template, formData);
    if (missing.length > 0) {
      addToast('error', `Required: ${missing.slice(0, 3).join(', ')}${missing.length > 3 ? '…' : ''}`);
      // Jump to first section with a missing field
      const firstMissing = template.fields.find(
        (field) => field.required && !field.readOnly && !String(formData[field.key] ?? '').trim()
      );
      if (firstMissing) {
        const idx = sections.indexOf(firstMissing.section);
        if (idx >= 0) setOpenSection(idx);
      }
      return;
    }

    try {
      setIsSubmitting(true);
      const { record, uploaded } = await saveSurveyRecord(template, formData, isOnline);

      setSavedFlash(record.record_id);
      addToast(
        uploaded ? 'success' : 'info',
        uploaded ? `Saved & sent · ${record.record_id}` : `Saved on phone · ${record.record_id}`
      );

      const encoderName = formData.encoder_name;
      const fresh = buildBlankForm(template);
      if (encoderName && 'encoder_name' in fresh) fresh.encoder_name = encoderName;
      setFormData(fresh);
      setOpenSection(0);

      setTimeout(() => setSavedFlash(null), 2500);
    } catch (err: any) {
      addToast('error', err?.message || 'Could not save');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!template) {
    return (
      <div className="mobile-encode">
        <p className="page-subtitle">Opening mobile survey…</p>
      </div>
    );
  }

  if (template.fields.length === 0) {
    return (
      <div className="mobile-encode">
        <div className="mobile-encode-card">
          <h1>No questions yet</h1>
          <p>Set up the form template on the main app first, then open this link again.</p>
        </div>
      </div>
    );
  }

  const totalFields = template.fields.length;
  const progress = Math.round((answeredCount / totalFields) * 100);

  return (
    <div className="mobile-encode">
      <Notification toasts={toasts} onDismiss={(id) => setToasts((t) => t.filter((item) => item.id !== id))} />

      <header className="mobile-encode-top">
        <div className="mobile-encode-brand">
          <Smartphone size={16} />
          <div>
            <strong>{template.name}</strong>
            <span>Mobile encode</span>
          </div>
        </div>
        {isOnline ? (
          <span className="badge-online">
            <Wifi size={11} /> On
          </span>
        ) : (
          <span className="badge-offline">
            <WifiOff size={11} /> Off
          </span>
        )}
      </header>

      <div className="mobile-progress">
        <div className="mobile-progress-bar" style={{ width: `${progress}%` }} />
      </div>
      <div className="mobile-progress-label">
        {answeredCount}/{totalFields} filled · {progress}%
      </div>

      {savedFlash && (
        <div className="mobile-saved-flash">
          <CheckCircle2 size={16} />
          Saved {savedFlash} — ready for next person
        </div>
      )}

      <form id="mobile-survey-form" onSubmit={handleSubmit} className="mobile-encode-form">
        {sections.map((section, index) => {
          const sectionFields = template.fields.filter((field) => field.section === section);
          const isOpen = openSection === index;
          const sectionDone = sectionFields.every(
            (field) => field.readOnly || String(formData[field.key] ?? '').trim() !== '' || !field.required
          );

          return (
            <section key={section} className={`mobile-section ${isOpen ? 'is-open' : ''}`}>
              <button
                type="button"
                className="mobile-section-toggle"
                onClick={() => setOpenSection(isOpen ? -1 : index)}
              >
                <span>
                  <em>{index + 1}</em>
                  {section}
                  {sectionDone && <CheckCircle2 size={14} className="mobile-section-check" />}
                </span>
                {isOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
              </button>

              {isOpen && (
                <div className="mobile-section-body">
                  {sectionFields.map((field) => (
                    <div key={field.key} className="mobile-field">
                      <label className="form-label">
                        {field.label}
                        {field.required && <span className="required">*</span>}
                      </label>
                      <SurveyFieldInput
                        field={field}
                        value={formData[field.key] ?? ''}
                        onChange={(value) => setValue(field.key, value)}
                        onRegenerateId={() => setValue('record_id', generateRecordId())}
                        large
                      />
                    </div>
                  ))}

                  <div className="mobile-section-nav">
                    {index < sections.length - 1 ? (
                      <button
                        type="button"
                        className="btn btn-secondary"
                        style={{ width: '100%' }}
                        onClick={() => setOpenSection(index + 1)}
                      >
                        Next section
                      </button>
                    ) : null}
                  </div>
                </div>
              )}
            </section>
          );
        })}

        <div className="mobile-encode-spacer" />
      </form>

      <div className="mobile-encode-footer">
        <button
          type="submit"
          form="mobile-survey-form"
          disabled={isSubmitting}
          className="btn btn-primary mobile-save-btn"
        >
          <Save size={18} />
          <span>{isSubmitting ? 'Saving…' : 'Save & Next'}</span>
        </button>
      </div>
    </div>
  );
}
