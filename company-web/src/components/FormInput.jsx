import { useState } from 'react';

export default function FormInput({
  label,
  type = 'text',
  placeholder,
  value,
  onChange,
  error,
  icon,
  required,
  disabled,
  autoComplete,
  ...props
}) {
  const [focused, setFocused] = useState(false);

  return (
    <div className="w-full">
      {label && (
        <label className="block font-label-field text-ink-900 text-xs font-semibold mb-2 flex items-center gap-1">
          {label}
          {required && <span className="text-danger-text">*</span>}
        </label>
      )}
      
      <div className="relative group">
        {icon && (
          <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-grey-600 text-[18px] pointer-events-none transition-all duration-200 group-focus-within:text-blue-700">
            {icon}
          </span>
        )}
        
        <input
          type={type}
          placeholder={placeholder}
          value={value}
          onChange={onChange}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          disabled={disabled}
          autoComplete={autoComplete}
          className={`w-full ${icon ? 'pl-10' : 'pl-4'} pr-4 py-2.5 border rounded-lg text-sm font-body-default transition-all duration-200 outline-none
            ${
              error
                ? 'border-danger-text/50 bg-danger-fill/30 focus:border-danger-text focus:ring-2 focus:ring-danger-text/20'
                : focused
                ? 'border-blue-700 bg-surface-white ring-2 ring-blue-600/20 shadow-sm'
                : 'border-grey-300 bg-surface-white hover:border-grey-400'
            }
            ${disabled ? 'bg-grey-100 text-grey-600 cursor-not-allowed' : 'text-ink-900 placeholder:text-grey-400'}
          `}
          {...props}
        />

        {/* Animated underline */}
        <div
          className={`absolute bottom-0 left-0 h-0.5 bg-gradient-to-r from-blue-700 to-indigo-700 rounded-full transition-all duration-300 ${
            focused ? 'w-full' : 'w-0'
          }`}
        />
      </div>

      {error && (
        <p className="text-danger-text text-xs font-label-field mt-1.5 flex items-center gap-1 animate-slide-up-fade">
          <span className="material-symbols-outlined text-[14px]">error</span>
          {error}
        </p>
      )}
    </div>
  );
}
