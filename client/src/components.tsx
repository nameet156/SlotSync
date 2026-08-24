import { motion } from 'framer-motion';
import clsx from 'clsx';

// ─── Reusable glass card ──────────────────────────────────────────────────────
export function GlassCard({
  children,
  className,
  onClick,
  selected,
}: {
  children: React.ReactNode;
  className?: string;
  onClick?: () => void;
  selected?: boolean;
}) {
  return (
    <motion.div
      onClick={onClick}
      whileHover={onClick ? { y: -4, scale: 1.015 } : undefined}
      whileTap={onClick ? { scale: 0.98 } : undefined}
      transition={{ type: 'spring', stiffness: 400, damping: 30 }}
      className={clsx(
        'rounded-2xl border p-5 cursor-default transition-colors duration-200',
        selected
          ? 'border-indigo-500/80 bg-indigo-950/40 shadow-lg shadow-indigo-900/30'
          : 'border-white/8 bg-white/4 hover:bg-white/7',
        onClick && 'cursor-pointer',
        className,
      )}
    >
      {children}
    </motion.div>
  );
}

// ─── Step indicator ───────────────────────────────────────────────────────────
export function StepDots({ total, current }: { total: number; current: number }) {
  return (
    <div className="flex gap-2 justify-center mb-10">
      {Array.from({ length: total }, (_, i) => (
        <motion.div
          key={i}
          animate={{ width: i === current ? 24 : 8, opacity: i <= current ? 1 : 0.3 }}
          transition={{ type: 'spring', stiffness: 500, damping: 40 }}
          className={clsx(
            'h-2 rounded-full',
            i === current ? 'bg-indigo-400' : 'bg-slate-600',
          )}
        />
      ))}
    </div>
  );
}

// ─── Section heading ──────────────────────────────────────────────────────────
export function SectionHeading({ children, sub }: { children: React.ReactNode; sub?: string }) {
  return (
    <div className="mb-6">
      <h2 className="text-xl font-semibold text-white">{children}</h2>
      {sub && <p className="text-sm text-slate-400 mt-1">{sub}</p>}
    </div>
  );
}

// ─── Skeleton loader ──────────────────────────────────────────────────────────
export function Skeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="grid gap-3">
      {Array.from({ length: rows }, (_, i) => (
        <div
          key={i}
          className="h-20 rounded-2xl bg-white/5 animate-pulse"
          style={{ animationDelay: `${i * 100}ms` }}
        />
      ))}
    </div>
  );
}

// ─── Primary button ───────────────────────────────────────────────────────────
export function Btn({
  children,
  onClick,
  disabled,
  loading,
  variant = 'primary',
}: {
  children: React.ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  loading?: boolean;
  variant?: 'primary' | 'ghost';
}) {
  return (
    <motion.button
      onClick={onClick}
      disabled={disabled || loading}
      whileHover={!disabled && !loading ? { scale: 1.02 } : undefined}
      whileTap={!disabled && !loading ? { scale: 0.97 } : undefined}
      transition={{ type: 'spring', stiffness: 500, damping: 40 }}
      className={clsx(
        'relative px-6 py-3 rounded-xl font-medium text-sm transition-all duration-200',
        variant === 'primary'
          ? 'bg-gradient-to-r from-indigo-500 to-violet-500 text-white shadow-lg shadow-indigo-900/40 hover:shadow-indigo-800/60 disabled:opacity-50 disabled:cursor-not-allowed'
          : 'border border-white/10 text-slate-300 hover:bg-white/5 disabled:opacity-40',
      )}
    >
      {loading ? (
        <span className="flex items-center gap-2">
          <span className="w-4 h-4 rounded-full border-2 border-white/30 border-t-white animate-spin" />
          Loading…
        </span>
      ) : children}
    </motion.button>
  );
}

// ─── Input field ──────────────────────────────────────────────────────────────
export function Field({
  label,
  name,
  type = 'text',
  value,
  onChange,
  placeholder,
  required,
}: {
  label: string;
  name: string;
  type?: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  required?: boolean;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={name} className="text-xs font-medium text-slate-400 uppercase tracking-wide">
        {label} {required && <span className="text-indigo-400">*</span>}
      </label>
      <input
        id={name}
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        required={required}
        className="bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500/60 focus:ring-2 focus:ring-indigo-500/20 transition-all duration-200"
      />
    </div>
  );
}
