import { useEffect, useState } from 'react';
import { Download, ExternalLink, Trash2, X } from 'lucide-react';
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
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card preview-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2 className="modal-title">{doc.title}</h2>
          <div className="doc-actions">
            {isPdf && fileSrc && (
              <a
                href={fileSrc}
                target="_blank"
                rel="noreferrer"
                className="icon-btn"
                title="Open PDF"
                aria-label="Open PDF"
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
        </div>

        <div className="preview-body">
          {loadingChunks ? (
            <div className="column-empty">Loading document...</div>
          ) : chunkError ? (
            <div className="error-banner">{chunkError}</div>
          ) : isPdf ? (
            <iframe className="preview-pdf" src={fileSrc} title={doc.title} />
          ) : (
            <img className="preview-img" src={fileSrc} alt={doc.title} />
          )}
        </div>
      </div>
    </div>
  );
}
