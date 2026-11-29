import { useEffect, useState } from 'react';

export default function PageLoader({ show = true, delay = 2000 }) {
  const [visible, setVisible] = useState(show);

  useEffect(() => {
    if (!show) {
      setVisible(false);
      return;
    }

    setVisible(true);
    const timer = setTimeout(() => setVisible(false), delay);
    return () => clearTimeout(timer);
  }, [show, delay]);

  if (!visible) return null;

  return (
    <div className="fixed inset-0 z-[9999] bg-surface-white/95 backdrop-blur-sm flex items-center justify-center">
      {/* Logo animation */}
      <div className="flex flex-col items-center gap-6">
        {/* Animated logo container */}
        <div className="relative w-20 h-20">
          {/* Outer rotating ring */}
          <div
            className="absolute inset-0 rounded-full border-2 border-transparent border-t-blue-700 border-r-blue-700"
            style={{
              animation: 'spin 2s linear infinite',
            }}
          />
          
          {/* Middle pulsing ring */}
          <div
            className="absolute inset-2 rounded-full border border-blue-600/30"
            style={{
              animation: 'pulse 2s ease-in-out infinite',
            }}
          />

          {/* Center logo icon */}
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="w-12 h-12 rounded-lg bg-gradient-to-br from-blue-700 to-indigo-700 flex items-center justify-center shadow-lg">
              <span className="material-symbols-outlined text-white text-2xl">account_balance</span>
            </div>
          </div>
        </div>

        {/* Loading text with staggered dots */}
        <div className="text-center">
          <p className="font-headline-md text-ink-900 text-lg font-semibold mb-3">
            Indi Rupee
          </p>
          <div className="flex items-center justify-center gap-1.5">
            <span className="text-xs font-label-field text-grey-600">Loading</span>
            <div className="flex gap-1">
              <div
                className="w-1.5 h-1.5 bg-blue-700 rounded-full"
                style={{
                  animation: 'bounce 1.4s infinite',
                  animationDelay: '0s',
                }}
              />
              <div
                className="w-1.5 h-1.5 bg-blue-700 rounded-full"
                style={{
                  animation: 'bounce 1.4s infinite',
                  animationDelay: '0.2s',
                }}
              />
              <div
                className="w-1.5 h-1.5 bg-blue-700 rounded-full"
                style={{
                  animation: 'bounce 1.4s infinite',
                  animationDelay: '0.4s',
                }}
              />
            </div>
          </div>
        </div>

        {/* Progress bar */}
        <div className="w-48 h-1 bg-grey-300 rounded-full overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-blue-700 to-indigo-700 rounded-full"
            style={{
              animation: 'slideProgress 2s ease-in-out infinite',
            }}
          />
        </div>
      </div>

      <style>{`
        @keyframes slideProgress {
          0% { width: 0%; }
          50% { width: 100%; }
          100% { width: 100%; }
        }

        @keyframes bounce {
          0%, 80%, 100% { transform: translateY(0); }
          40% { transform: translateY(-6px); }
        }

        @keyframes spin {
          to { transform: rotate(360deg); }
        }

        @keyframes pulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.5; }
        }
      `}</style>
    </div>
  );
}
