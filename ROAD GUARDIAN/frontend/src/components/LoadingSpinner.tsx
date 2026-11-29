import { clsx } from 'clsx';

interface LoadingSpinnerProps {
  size?: 'sm' | 'md' | 'lg';
  label?: string;
  className?: string;
}

export default function LoadingSpinner({ size = 'md', label, className }: LoadingSpinnerProps) {
  const sizeClasses = {
    sm: 'w-4 h-4 border-2',
    md: 'w-8 h-8 border-2',
    lg: 'w-12 h-12 border-3',
  };

  return (
    <div className={clsx('flex flex-col items-center gap-3', className)}>
      <div className={clsx(
        'rounded-full border-transparent border-t-cyan-400 border-r-teal-400 animate-spin',
        sizeClasses[size]
      )} style={{ borderStyle: 'solid' }} />
      {label && <p className="text-gray-400 text-sm">{label}</p>}
    </div>
  );
}
