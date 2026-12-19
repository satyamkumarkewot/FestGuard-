import React from 'react';
import { Loader2 } from 'lucide-react';

export default function LoadingSpinner({ label = 'Loading data...', fullHeight = false }) {
  return (
    <div className={`flex flex-col items-center justify-center gap-3 ${fullHeight ? 'min-h-[60vh]' : 'py-14'}`}>
      <Loader2 className="w-7 h-7 text-navy-700 animate-spin" />
      <p className="text-sm font-medium text-slate-500">{label}</p>
    </div>
  );
}
