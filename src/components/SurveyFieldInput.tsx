'use client';

import React from 'react';
import { RefreshCw } from 'lucide-react';
import SearchableSelect from '@/components/SearchableSelect';
import { TemplateField } from '@/types';

interface SurveyFieldInputProps {
  field: TemplateField;
  value: string;
  onChange: (value: string) => void;
  onRegenerateId?: () => void;
  large?: boolean;
}

export default function SurveyFieldInput({
  field,
  value,
  onChange,
  onRegenerateId,
  large = false
}: SurveyFieldInputProps) {
  const inputClass = large ? 'form-input form-input-mobile' : 'form-input';
  const selectClass = large ? 'form-select form-select-mobile' : 'form-select';
  const textareaClass = large ? 'form-textarea form-textarea-mobile' : 'form-textarea';

  if (field.type === 'select') {
    const options = field.options ?? [];
    const useSearch = field.searchable || options.length > 8;

    if (useSearch) {
      return (
        <SearchableSelect
          name={field.key}
          options={options}
          value={value}
          onChange={onChange}
          placeholder={field.placeholder || `Search ${field.label.toLowerCase()}...`}
          searchPlaceholder={`Type to search ${field.label.toLowerCase()}...`}
          emptyMessage="No match found"
        />
      );
    }

    return (
      <select
        name={field.key}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={selectClass}
      >
        {options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    );
  }

  if (field.type === 'textarea') {
    return (
      <textarea
        name={field.key}
        rows={large ? 4 : 3}
        placeholder={field.placeholder || ''}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={textareaClass}
      />
    );
  }

  const inputType =
    field.type === 'phone'
      ? 'tel'
      : field.type === 'number'
      ? 'number'
      : field.type === 'date'
      ? 'date'
      : field.type === 'email'
      ? 'email'
      : 'text';

  const input = (
    <input
      type={inputType}
      name={field.key}
      placeholder={field.placeholder || ''}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      readOnly={field.readOnly}
      required={field.required}
      className={inputClass}
      inputMode={field.type === 'phone' ? 'tel' : field.type === 'number' ? 'numeric' : undefined}
      autoComplete={field.type === 'phone' ? 'tel' : field.key.includes('name') ? 'name' : 'off'}
    />
  );

  if (field.key === 'record_id') {
    return (
      <div style={{ display: 'flex', gap: '0.4rem' }}>
        {input}
        <button
          type="button"
          onClick={onRegenerateId}
          className="btn btn-secondary btn-icon"
          title="New Record ID"
        >
          <RefreshCw size={14} />
        </button>
      </div>
    );
  }

  return input;
}
