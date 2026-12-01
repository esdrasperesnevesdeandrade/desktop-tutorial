import { useToast } from "@/components/ui/use-toast";
import { Toaster as SonnerToaster } from "sonner";
import { X } from "lucide-react";

export function Toaster() {
  const { toasts, dismiss } = useToast();

  return (
    <>
      <div className="fixed bottom-4 right-4 z-[100] flex flex-col gap-2 w-[calc(100%-2rem)] max-w-sm">
        {toasts.filter((t) => t.open).map(({ id, title, description, variant }) => (
          <div
            key={id}
            className={`relative rounded-lg border p-4 pr-8 shadow-lg bg-white ${variant === "destructive" ? "border-red-300 bg-red-50 text-red-900" : "border-slate-200 text-slate-900"}`}
          >
            {title && <div className="text-sm font-semibold">{title}</div>}
            {description && <div className="text-sm opacity-90">{description}</div>}
            <button onClick={() => dismiss(id)} className="absolute right-2 top-2 opacity-60 hover:opacity-100">
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
      <SonnerToaster position="top-right" richColors />
    </>
  );
}
