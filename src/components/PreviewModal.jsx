import { Download, Trash2, X } from 'lucide-react';

export default function PreviewModal({ doc, onClose, onDelete }) {
  if (!doc) return null;

  const isPdf =
    doc.mimeType?.includes('pdf') ||
    doc.originalName?.toLowerCase().endsWith('.pdf') ||
    doc.fileUrl?.toLowerCase().endsWith('.pdf');

  const fileSrc = doc.fileUrl || `/api/documents/${doc._id}/file`;
  const downloadHref = fileSrc.startsWith('http')
    ? fileSrc
    : `${fileSrc}?download=1`;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card preview-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2 className="modal-title">{doc.title}</h2>
          <div className="doc-actions">
            <a
              href={downloadHref}
              download={doc.originalName || doc.title}
              target="_blank"
              rel="noreferrer"
              className="icon-btn"
              title="Download"
              aria-label="Download"
            >
              <Download size={19} />
            </a>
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
          {isPdf ? (
            <iframe className="preview-pdf" src={fileSrc} title={doc.title} />
          ) : (
            <img className="preview-img" src={fileSrc} alt={doc.title} />
          )}
        </div>
      </div>
    </div>
  );
}
