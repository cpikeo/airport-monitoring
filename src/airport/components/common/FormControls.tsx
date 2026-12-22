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
    <label htmlFor={htmlFor} className="text-[13px] font-medium text-[#141F33]">
      {label}
      {required ? <span className="ml-1 text-[#C13A3A]">*</span> : null}
    </label>
    {children}
    {error ? (
      <span className="text-[12px] text-[#C13A3A]">{error}</span>
    ) : hint ? (
      <span className="text-[12px] text-[#828B9B]">{hint}</span>
    ) : null}
  </div>
);

export const TextInput: React.FC<React.InputHTMLAttributes<HTMLInputElement>> = ({
  className = '',
  ...props
}) => (
  <input
    {...props}
    className={`h-[34px] w-full rounded-[5px] border border-[#D6D2C8] bg-white px-3 text-[13px] text-[#141F33] placeholder:text-[#828B9B] hover:border-[#C7C2B6] focus:border-[#2457B8] focus:ring-2 focus:ring-[#2457B8]/12 focus:outline-none disabled:bg-[#F3F2EE] disabled:text-[#828B9B] transition-all ${className}`}
  />
);

export const SelectInput: React.FC<React.SelectHTMLAttributes<HTMLSelectElement>> = ({
  className = '',
  children,
  ...props
}) => (
  <select
    {...props}
    className={`h-[34px] rounded-[5px] border border-[#D6D2C8] bg-white px-3 text-[13px] text-[#141F33] hover:border-[#C7C2B6] focus:border-[#2457B8] focus:ring-2 focus:ring-[#2457B8]/12 focus:outline-none disabled:bg-[#F3F2EE] disabled:text-[#828B9B] transition-all ${className}`}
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
    className={`w-full rounded-[5px] border border-[#D6D2C8] bg-white px-3 py-2 text-[13px] text-[#141F33] placeholder:text-[#828B9B] hover:border-[#C7C2B6] focus:border-[#2457B8] focus:ring-2 focus:ring-[#2457B8]/12 focus:outline-none disabled:bg-[#F3F2EE] transition-all ${className}`}
  />
);
