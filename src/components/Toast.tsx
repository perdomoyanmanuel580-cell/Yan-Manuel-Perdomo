interface ToastProps {
  message: string | null;
}

export function Toast({ message }: ToastProps) {
  if (!message) return null;
  return (
    <div className="pointer-events-none fixed bottom-20 lg:bottom-6 left-1/2 z-50 -translate-x-1/2 animate-fade-in">
      <div className="rounded-lg bg-[#27272A] px-4 py-2.5 text-xs font-medium text-white shadow-xl ring-1 ring-white/10 whitespace-nowrap">
        {message}
      </div>
    </div>
  );
}
