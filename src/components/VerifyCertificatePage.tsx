import { useQuery } from '@tanstack/react-query';
import { BadgeCheck, CircleX, Loader2 } from 'lucide-react';
import { api } from '../services/api';
import { formatDate } from '../utils/date';
import { useSEO } from '../hooks/useSEO';

// Opened by the QR code printed on a certificate: /verify/<certificate no>
export default function VerifyCertificatePage({ certificateNo }: { certificateNo: string }) {
  useSEO({ title: 'Verify Certificate | T2U', description: 'Check that a T2U course completion certificate is genuine.' });

  const { data, isLoading, isError } = useQuery({
    queryKey: ['verify-certificate', certificateNo],
    queryFn: () => api.certificates.verify(certificateNo),
  });

  return (
    <main className="min-h-screen bg-background text-foreground flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-xl border border-border bg-card p-6 space-y-5">
        {isLoading ? (
          <p className="flex items-center gap-2 text-sm"><Loader2 className="w-5 h-5 animate-spin" /> Checking certificate…</p>
        ) : isError || !data ? (
          <p className="text-sm">Could not check this certificate. Please try again.</p>
        ) : data.valid ? (
          <>
            <h1 className="flex items-center gap-2 text-lg font-bold"><BadgeCheck className="w-6 h-6 text-emerald-500" /> Genuine certificate</h1>
            <dl className="space-y-3 text-sm">
              {[
                ['Awarded to', data.student_name],
                ['Course', data.course_title],
                ['Completion date', formatDate(data.issued_at)],
                ['Certificate ID', data.certificate_no],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="text-xs text-muted-foreground">{label}</dt>
                  <dd className="font-semibold break-words">{value}</dd>
                </div>
              ))}
            </dl>
          </>
        ) : (
          <>
            <h1 className="flex items-center gap-2 text-lg font-bold"><CircleX className="w-6 h-6 text-red-500" /> Not a valid certificate</h1>
            <p className="text-sm text-muted-foreground break-words">No active certificate has the ID {certificateNo}.</p>
          </>
        )}
        <a href="/" className="inline-block text-sm font-semibold text-primary hover:underline">Go to T2U home</a>
      </div>
    </main>
  );
}
