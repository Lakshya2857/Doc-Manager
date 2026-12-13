import { useEffect, useState } from 'react';
import { ArrowLeft, Download, ExternalLink, Trash2, X } from 'lucide-react';
import {
  assembleChunkedDocumentBlobUrl,
  downloadDocumentFile,
  getDocumentFileUrl,
} from '../api';

export default function PreviewModal({ doc, onClose, onDelete }) {
  const [chunkBlobUrl, setChunkBlobUrl] = useState('');
  const [loadingChunks, setLoadingChunks] = useState(false);
  const [chunkError, setChunkError] = useState('');

  useEffect(() => {
    if (!doc) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [doc, onClose]);

  useEffect(() => {
    if (!doc || !doc.isChunked) {
      setChunkBlobUrl('');
      setLoadingChunks(false);
      setChunkError('');
      return undefined;
    }

    let cancelled = false;
    let createdUrl = '';
    setLoadingChunks(true);
    setChunkError('');

    assembleChunkedDocumentBlobUrl(doc)
      .then((url) => {
        if (cancelled) {
          URL.revokeObjectURL(url);
          return;
        }
        createdUrl = url;
        setChunkBlobUrl(url);
        setLoadingChunks(false);
      })
      .catch((err) => {
        if (!cancelled) {
          setChunkError(err.message || 'Could not load document');
          setLoadingChunks(false);
        }
      });

    return () => {
      cancelled = true;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [doc]);

  if (!doc) return null;

  const isPdf =
    doc.mimeType?.includes('pdf') ||
    doc.originalName?.toLowerCase().endsWith('.pdf') ||
    doc.fileUrl?.toLowerCase().endsWith('.pdf');

  const fileSrc = doc.isChunked ? chunkBlobUrl : getDocumentFileUrl(doc, false);

  return (
    <div className="preview-fullscreen" role="dialog" aria-modal="true" aria-label={doc.title}>
      <header className="preview-topbar">
        <div className="preview-topbar-left">
          <button
            type="button"
            className="back-btn"
            onClick={onClose}
            aria-label="Back"
          >
            <ArrowLeft size={16} />
            <span className="hide-xs">Back</span>
          </button>
          <h2 className="preview-title">{doc.title}</h2>
        </div>

        <div className="doc-actions">
          {fileSrc && (
            <a
              href={fileSrc}
              target="_blank"
              rel="noreferrer"
              className="icon-btn"
              title="Open in new tab"
              aria-label="Open in new tab"
            >
              <ExternalLink size={18} />
            </a>
          )}
          <button
            type="button"
            className="icon-btn"
            onClick={() => downloadDocumentFile(doc)}
            title="Download"
            aria-label="Download"
          >
            <Download size={19} />
          </button>
          <button
            type="button"
            className="icon-btn danger"
            onClick={() => onDelete(doc)}
            title="Delete"
            aria-label="Delete"
          >
            <Trash2 size={19} />
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            title="Close"
            aria-label="Close"
          >
            <X size={20} />
          </button>
        </div>
      </header>

      <div className="preview-fullscreen-body">
        {loadingChunks ? (
          <div className="column-empty">Loading document...</div>
        ) : chunkError ? (
          <div className="error-banner">{chunkError}</div>
        ) : isPdf ? (
          <iframe className="preview-pdf-full" src={fileSrc} title={doc.title} />
        ) : (
          <img className="preview-img-full" src={fileSrc} alt={doc.title} />
        )}
      </div>
    </div>
  );
}
