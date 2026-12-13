import { useState } from 'react';
import { Upload, X } from 'lucide-react';

export default function AddDocumentSectionModal({ onClose, onAdd }) {
  const [name, setName] = useState('');
  const [files, setFiles] = useState([]);
  const [dragActive, setDragActive] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [progressText, setProgressText] = useState('');
  const [error, setError] = useState('');

  const addFiles = (fileList) => {
    const incoming = Array.from(fileList || []);
    if (incoming.length === 0) return;
    setFiles((prev) => [...prev, ...incoming]);
  };

  const removeFile = (index) => {
    setFiles((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Please enter document name.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      await onAdd({
        name: trimmed,
        files,
        onProgress: (done, total) => setProgressText(`Uploading ${done}/${total}...`),
      });
      onClose();
    } catch (err) {
      setError(err.message || 'Could not add document');
      setSubmitting(false);
      setProgressText('');
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2 className="modal-title">Add New Document</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          {error && <div className="error-banner">{error}</div>}

          <label className="field-label" htmlFor="new-doc-section-input">
            Name of Document
          </label>
          <input
            id="new-doc-section-input"
            type="text"
            className="text-input"
            placeholder="e.g. PAN Card, Passport, License"
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoFocus
          />

          <label
            className={`file-dropzone ${dragActive ? 'drag-active' : ''}`}
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              addFiles(e.dataTransfer.files);
            }}
          >
            <Upload size={22} color="var(--brand-blue)" />
            <span>
              {files.length > 0
                ? `${files.length} file${files.length > 1 ? 's' : ''} attached — add more`
                : 'Attach PDF or Images (optional, multiple allowed)'}
            </span>
            <input
              type="file"
              accept="image/*,.pdf,application/pdf"
              multiple
              hidden
              onChange={(e) => {
                addFiles(e.target.files);
                e.target.value = '';
              }}
            />
          </label>

          {files.length > 0 && (
            <div className="selected-files-list">
              {files.map((file, idx) => (
                <div key={`${file.name}-${idx}`} className="selected-file-chip">
                  <span className="selected-file-name">{file.name}</span>
                  <button
                    type="button"
                    className="icon-btn danger"
                    onClick={() => removeFile(idx)}
                    aria-label={`Remove ${file.name}`}
                  >
                    <X size={15} />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="modal-footer">
            <button type="button" className="btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn-primary" disabled={submitting}>
              {submitting ? progressText || 'Adding...' : 'Add'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
