import React from 'react';

interface FormFieldProps {
  label: string;
  required?: boolean;
  hint?: string;
  error?: string;
  htmlFor?: string;
  children: React.ReactNode;
}

export const FormField: React.FC<FormFieldProps> = ({
  label,
  required,
  hint,
  error,
  htmlFor,
  children,
}) => (
  <div className="flex flex-col gap-1.5">
    <label htmlFor={htmlFor} className="text-[13px] font-medium text-[#202938]">
      {label}
      {required ? <span className="ml-1 text-[#D14B4B]">*</span> : null}
    </label>
    {children}
    {error ? (
      <span className="text-[12px] text-[#D14B4B]">{error}</span>
    ) : hint ? (
      <span className="text-[12px] text-[#8A94A6]">{hint}</span>
    ) : null}
  </div>
);

export const TextInput: React.FC<React.InputHTMLAttributes<HTMLInputElement>> = ({
  className = '',
  ...props
}) => (
  <input
    {...props}
    className={`h-[34px] w-full rounded-[6px] border border-[#DCE2EC] bg-white px-3 text-[13px] text-[#202938] placeholder:text-[#8A94A6] hover:border-[#CBD5E1] focus:border-[#3867C9] focus:ring-2 focus:ring-[#3867C9]/12 focus:outline-none disabled:bg-[#F4F6F8] disabled:text-[#8A94A6] transition-all ${className}`}
  />
);

export const SelectInput: React.FC<React.SelectHTMLAttributes<HTMLSelectElement>> = ({
  className = '',
  children,
  ...props
}) => (
  <select
    {...props}
    className={`h-[34px] rounded-[6px] border border-[#DCE2EC] bg-white px-3 text-[13px] text-[#202938] hover:border-[#CBD5E1] focus:border-[#3867C9] focus:ring-2 focus:ring-[#3867C9]/12 focus:outline-none disabled:bg-[#F4F6F8] disabled:text-[#8A94A6] transition-all ${className}`}
  >
    {children}
  </select>
);

export const TextArea: React.FC<React.TextareaHTMLAttributes<HTMLTextAreaElement>> = ({
  className = '',
  ...props
}) => (
  <textarea
    {...props}
    className={`w-full rounded-[6px] border border-[#DCE2EC] bg-white px-3 py-2 text-[13px] text-[#202938] placeholder:text-[#8A94A6] hover:border-[#CBD5E1] focus:border-[#3867C9] focus:ring-2 focus:ring-[#3867C9]/12 focus:outline-none disabled:bg-[#F4F6F8] transition-all ${className}`}
  />
);
