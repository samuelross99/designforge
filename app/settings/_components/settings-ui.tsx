'use client';

import React from 'react';

// =============================================================================
// Toggle Component
// =============================================================================

export function Toggle({
  checked,
  onChange,
  label,
  description,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  description?: string;
}) {
  return (
    <div className="flex items-center justify-between py-3">
      <div>
        <div className="text-sm font-medium text-gray-200">{label}</div>
        {description && (
          <div className="text-xs text-gray-500 mt-0.5">{description}</div>
        )}
      </div>
      <button
        type="button"
        className={`toggle ${checked ? 'toggle-on' : 'toggle-off'}`}
        onClick={() => onChange(!checked)}
        role="switch"
        aria-checked={checked}
      >
        <span
          className={`toggle-thumb ${checked ? 'translate-x-5' : 'translate-x-0'}`}
        />
      </button>
    </div>
  );
}

// =============================================================================
// Number Input Component
// =============================================================================

export function NumberInput({
  value,
  onChange,
  label,
  description,
  min,
  max,
  step = 1,
}: {
  value: number;
  onChange: (value: number) => void;
  label: string;
  description?: string;
  min?: number;
  max?: number;
  step?: number;
}) {
  return (
    <div className="py-3">
      <div className="flex items-center justify-between mb-2">
        <div>
          <div className="text-sm font-medium text-gray-200">{label}</div>
          {description && (
            <div className="text-xs text-gray-500 mt-0.5">{description}</div>
          )}
        </div>
        <input
          type="number"
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          min={min}
          max={max}
          step={step}
          className="input w-24 text-right"
        />
      </div>
    </div>
  );
}

// =============================================================================
// Text Input Component
// =============================================================================

export function TextInput({
  value,
  onChange,
  label,
  description,
  placeholder,
  type = 'text',
}: {
  value: string;
  onChange: (value: string) => void;
  label: string;
  description?: string;
  placeholder?: string;
  type?: 'text' | 'url';
}) {
  return (
    <div className="py-3">
      <div className="text-sm font-medium text-gray-200 mb-1">{label}</div>
      {description && (
        <div className="text-xs text-gray-500 mb-2">{description}</div>
      )}
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="input w-full"
      />
    </div>
  );
}

// =============================================================================
// Select Input Component
// =============================================================================

export function SelectInput<T extends string>({
  value,
  onChange,
  label,
  description,
  options,
}: {
  value: T;
  onChange: (value: T) => void;
  label: string;
  description?: string;
  options: { value: T; label: string }[];
}) {
  return (
    <div className="py-3">
      <div className="text-sm font-medium text-gray-200 mb-1">{label}</div>
      {description && (
        <div className="text-xs text-gray-500 mb-2">{description}</div>
      )}
      <select
        value={value}
        onChange={(e) => onChange(e.target.value as T)}
        className="input w-full"
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    </div>
  );
}

// =============================================================================
// Settings Section Component
// =============================================================================

export function SettingsSection({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="card mb-6">
      <div className="border-b border-gray-800 pb-4 mb-4">
        <h2 className="text-lg font-semibold text-white">{title}</h2>
        {description && (
          <p className="text-sm text-gray-400 mt-1">{description}</p>
        )}
      </div>
      <div className="divide-y divide-gray-800">{children}</div>
    </div>
  );
}
