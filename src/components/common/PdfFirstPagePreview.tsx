import { useEffect, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfjsWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { FileText } from 'lucide-react';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;

interface PdfFirstPagePreviewProps {
  pdfUrl: string;
  title: string;
}

export function PdfFirstPagePreview({ pdfUrl, title }: PdfFirstPagePreviewProps) {
  const [previewDataUrl, setPreviewDataUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setPreviewDataUrl(null);
    setFailed(false);

    if (!pdfUrl) {
      setFailed(true);
      return;
    }

    const renderFirstPage = async () => {
      try {
        const loadingTask = pdfjsLib.getDocument({ url: pdfUrl });
        const pdf = await loadingTask.promise;
        if (cancelled) return;

        const page = await pdf.getPage(1);
        if (cancelled) return;

        // Render at crisp resolution (~720px wide) so seals, logos, and text stay sharp
        const baseViewport = page.getViewport({ scale: 1 });
        const targetWidth = 720;
        const scale = Math.min(2.2, Math.max(1, targetWidth / baseViewport.width));
        const viewport = page.getViewport({ scale });

        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          throw new Error('Canvas 2D context unavailable');
        }
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);

        await page.render({ canvasContext: ctx, canvas, viewport }).promise;
        if (cancelled) return;

        setPreviewDataUrl(canvas.toDataURL('image/png'));
      } catch {
        if (!cancelled) {
          setFailed(true);
        }
      }
    };

    void renderFirstPage();

    return () => {
      cancelled = true;
    };
  }, [pdfUrl]);

  if (previewDataUrl) {
    return (
      <img
        src={previewDataUrl}
        alt={`${title} first page preview`}
        className="cert-thumb-img"
      />
    );
  }

  return (
    <div className="cert-thumb-loading" aria-label={failed ? 'Certificate PDF' : 'Loading certificate preview'}>
      <FileText size={26} aria-hidden="true" />
      <span>{failed ? title : 'Loading preview...'}</span>
    </div>
  );
}
