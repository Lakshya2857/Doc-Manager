import { useState } from 'react';
import { ChevronDown, Upload, X } from 'lucide-react';

function stripExtension(filename) {
  return filename.replace(/\.[^/.]+$/, '');
}

export default function UploadDocModal({
  category,
  sections = [],
  onClose,
  onUpload,
}) {
  const [selectedCategory, setSelectedCategory] = useState(
    category || sections[0] || 'Aadhar Card'
  );
  const [items, setItems] = useState([]);
  const [dragActive, setDragActive] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progressText, setProgressText] = useState('');
  const [error, setError] = useState('');

  const addFiles = (fileList) => {
    const incoming = Array.from(fileList || []);
    if (incoming.length === 0) return;
    setError('');
    setItems((prev) => {
      const next = [...prev];
      for (const file of incoming) {
        const defaultTitle =
          prev.length === 0 && incoming.length === 1 && selectedCategory
            ? `${selectedCategory} - ${stripExtension(file.name)}`
            : stripExtension(file.name) || selectedCategory || 'Document';
        next.push({
          id: `${file.name}-${file.size}-${file.lastModified}-${Math.random()}`,
          file,
          title: defaultTitle,
        });
      }
      return next;
    });
  };

  const updateTitle = (id, title) => {
    setItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, title } : item))
    );
  };

  const removeItem = (id) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (items.length === 0) {
      setError('Please choose at least one file.');
      return;
    }
    setUploading(true);
    setError('');
    setProgressText(`Uploading ${items.length}...`);
    try {
      await onUpload({
        items: items.map((it) => ({
          file: it.file,
          title: it.title.trim() || stripExtension(it.file.name) || selectedCategory,
        })),
        category: selectedCategory,
        onProgress: (done, total) => setProgressText(`Uploading ${done}/${total}...`),
      });
      onClose();
    } catch (err) {
      setError(err.message || 'Upload failed');
      setUploading(false);
      setProgressText('');
    }
  };

  const fieldOptions = sections.length > 0 ? sections : [selectedCategory];

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2 className="modal-title">Upload Document</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          {error && <div className="error-banner">{error}</div>}

          <label className="field-label" htmlFor="upload-field-select">
            Document Field
          </label>
          <div className="select-wrap">
            <select
              id="upload-field-select"
              className="select-input"
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
            >
              {fieldOptions.map((sec) => (
                <option key={sec} value={sec}>
                  {sec}
                </option>
              ))}
            </select>
            <ChevronDown size={18} className="select-chevron" />
          </div>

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
            <Upload size={24} color="var(--brand-blue)" />
            <span>
              {items.length > 0
                ? `${items.length} file${items.length > 1 ? 's' : ''} selected — add more`
                : 'Choose or drop PDF / Images (multiple allowed)'}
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

          {items.length > 0 && (
            <div className="selected-files-list">
              {items.map((item) => (
                <div key={item.id} className="selected-file-row">
                  <input
                    type="text"
                    className="text-input compact"
                    value={item.title}
                    onChange={(e) => updateTitle(item.id, e.target.value)}
                    placeholder="Document name"
                    aria-label={`Name for ${item.file.name}`}
                  />
                  <button
                    type="button"
                    className="icon-btn danger"
                    onClick={() => removeItem(item.id)}
                    aria-label={`Remove ${item.file.name}`}
                  >
                    <X size={16} />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="modal-footer">
            <button type="button" className="btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn-primary" disabled={uploading}>
              {uploading
                ? progressText || 'Uploading...'
                : items.length > 1
                ? `Upload (${items.length})`
                : 'Upload'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
