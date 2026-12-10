import { useState } from 'react';
import { Upload, X } from 'lucide-react';

export default function AddDocumentSectionModal({ onClose, onAdd }) {
  const [name, setName] = useState('');
  const [file, setFile] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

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
      await onAdd({ name: trimmed, file });
      onClose();
    } catch (err) {
      setError(err.message || 'Could not add document');
      setSubmitting(false);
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

          <label className="file-dropzone">
            <Upload size={22} color="#51afe3" />
            <span>{file ? file.name : 'Attach PDF or Image (optional)'}</span>
            <input
              type="file"
              accept="image/*,.pdf"
              hidden
              onChange={(e) => setFile(e.target.files?.[0] || null)}
            />
          </label>

          <div className="modal-footer">
            <button type="button" className="btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn-primary" disabled={submitting}>
              {submitting ? 'Adding...' : 'Add'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
