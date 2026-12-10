import { useState } from 'react';
import { Upload, X } from 'lucide-react';

const CATEGORY_LABELS = {
  aadhar: 'Aadhar Card',
  pan: 'PAN Card',
  other: 'Other Documents',
};

export default function UploadDocModal({ category, onClose, onUpload }) {
  const [file, setFile] = useState(null);
  const [title, setTitle] = useState(
    category === 'other' ? '' : CATEGORY_LABELS[category] || ''
  );
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  const handleFileChange = (selected) => {
    if (!selected) return;
    setFile(selected);
    if (category === 'other' && !title.trim()) {
      setTitle(selected.name.replace(/\.[^/.]+$/, ''));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!file) {
      setError('Please choose a file.');
      return;
    }
    setUploading(true);
    setError('');
    try {
      await onUpload({ file, category, title: title.trim() });
      onClose();
    } catch (err) {
      setError(err.message || 'Upload failed');
      setUploading(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2 className="modal-title">Add {CATEGORY_LABELS[category]}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          {error && <div className="error-banner">{error}</div>}

          <label className="file-dropzone">
            <Upload size={24} color="#51afe3" />
            <span>{file ? file.name : 'Choose PDF or Image'}</span>
            <input
              type="file"
              accept="image/*,.pdf"
              hidden
              onChange={(e) => handleFileChange(e.target.files?.[0])}
            />
          </label>

          <label className="field-label" htmlFor="doc-title-input">
            Document Name
          </label>
          <input
            id="doc-title-input"
            type="text"
            className="text-input"
            placeholder="e.g. Driving License"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />

          <div className="modal-footer">
            <button type="button" className="btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn-primary" disabled={uploading}>
              {uploading ? 'Uploading...' : 'Upload'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
