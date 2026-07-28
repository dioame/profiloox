'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  FileText,
  Save,
  Shield,
  User,
  CreditCard,
  Notebook,
  Wifi,
  WifiOff,
  SlidersHorizontal
} from 'lucide-react';
import { SurveyTemplate } from '@/types';
import Notification, { ToastMessage } from '@/components/Notification';
import SurveyFieldInput from '@/components/SurveyFieldInput';
import { loadTemplate, sectionsOf } from '@/lib/template';
import {
  buildBlankForm,
  generateRecordId,
  saveSurveyRecord,
  validateRequiredFields
} from '@/lib/surveyForm';
import { getStoredEncoderName } from '@/lib/offlinePrep';

const SECTION_ICONS = [Shield, User, CreditCard, Notebook];

export default function SurveyPage() {
  const router = useRouter();
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isOnline, setIsOnline] = useState(true);
  const [template, setTemplate] = useState<SurveyTemplate | null>(null);
  const [formData, setFormData] = useState<Record<string, string>>({});

  useEffect(() => {
    const activeTemplate = loadTemplate();
    setTemplate(activeTemplate);
    const blank = buildBlankForm(activeTemplate);
    const encoderName = getStoredEncoderName();
    if (encoderName && 'encoder_name' in blank) {
      blank.encoder_name = encoderName;
    }
    setFormData(blank);

    setIsOnline(navigator.onLine);
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const addToast = (type: 'success' | 'error' | 'info', message: string) => {
    const id = Date.now().toString();
    setToasts((prev) => [...prev, { id, type, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  };

  const setValue = (key: string, value: string) => {
    setFormData((prev) => ({ ...prev, [key]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!template) return;

    const missing = validateRequiredFields(template, formData);
    if (missing.length > 0) {
      addToast('error', `Please complete: ${missing.join(', ')}`);
      return;
    }

    try {
      setIsSubmitting(true);
      const { record, uploaded } = await saveSurveyRecord(template, formData, isOnline);

      if (uploaded) {
        addToast('success', `Record ${record.record_id} saved and sent to the cloud server.`);
      } else {
        addToast(
          'info',
          `Record ${record.record_id} saved on this device. It will be sent automatically once you are back online.`
        );
      }

      const encoderName = formData.encoder_name || getStoredEncoderName();
      const fresh = buildBlankForm(template);
      if (encoderName && 'encoder_name' in fresh) fresh.encoder_name = encoderName;
      setFormData(fresh);
    } catch (err: any) {
      console.error('Submission error:', err);
      addToast('error', `Could not save this record: ${err?.message || 'unknown problem'}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!template) {
    return (
      <div className="glass-panel panel page-wrap">
        <p style={{ color: 'var(--text-secondary)' }}>Opening the survey form...</p>
      </div>
    );
  }

  const sections = sectionsOf(template.fields);

  return (
    <div className="page-wrap">
      <Notification toasts={toasts} onDismiss={(id) => setToasts((t) => t.filter((item) => item.id !== id))} />

      <div className="glass-panel page-header">
        <div className="page-header-text">
          <h1 className="page-title">
            <FileText size={18} style={{ color: 'var(--accent-blue)' }} />
            {template.name}
          </h1>
          <p className="page-subtitle">
            Works offline. Questions follow the{' '}
            <Link href="/settings" style={{ color: 'var(--accent-blue)', fontWeight: 600 }}>
              form template
            </Link>
            .
          </p>
        </div>

        {isOnline ? (
          <span className="badge-online">
            <Wifi size={12} /> Connected
          </span>
        ) : (
          <span className="badge-offline">
            <WifiOff size={12} /> Offline
          </span>
        )}
      </div>

      {template.fields.length === 0 ? (
        <div className="glass-panel panel empty-state">
          <SlidersHorizontal size={28} style={{ color: 'var(--text-muted)', marginBottom: '0.5rem' }} />
          <h2 style={{ fontSize: '1rem', marginBottom: '0.35rem' }}>No questions yet</h2>
          <p className="page-subtitle" style={{ marginBottom: '0.85rem' }}>
            Add questions in Settings first.
          </p>
          <Link href="/settings" className="btn btn-primary">
            <SlidersHorizontal size={14} />
            <span>Open Form Template</span>
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="glass-panel panel">
          {sections.map((section, index) => {
            const Icon = SECTION_ICONS[index % SECTION_ICONS.length];
            const sectionFields = template.fields.filter((field) => field.section === section);

            return (
              <div key={section} className="form-section">
                <div className="form-section-title">
                  <Icon size={15} />
                  <span>{`${index + 1}. ${section}`}</span>
                </div>

                <div className="form-grid">
                  {sectionFields.map((field) => (
                    <div
                      key={field.key}
                      className="form-group"
                      style={{ gridColumn: `span ${field.span ?? 6}` }}
                    >
                      <label className="form-label">
                        {field.label}
                        {field.required && <span className="required">*</span>}
                      </label>
                      <SurveyFieldInput
                        field={field}
                        value={formData[field.key] ?? ''}
                        onChange={(value) => setValue(field.key, value)}
                        onRegenerateId={() => setValue('record_id', generateRecordId())}
                      />
                    </div>
                  ))}
                </div>
              </div>
            );
          })}

          <div className="form-actions">
            <button type="button" onClick={() => router.push('/records')} className="btn btn-secondary">
              View Records
            </button>
            <button type="submit" disabled={isSubmitting} className="btn btn-primary">
              <Save size={14} />
              <span>{isSubmitting ? 'Saving...' : 'Save Record'}</span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
