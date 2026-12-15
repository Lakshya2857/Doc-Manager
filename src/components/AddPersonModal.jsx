import { useState } from 'react';
import { UserPlus, X } from 'lucide-react';

export default function AddPersonModal({ role = 'doctor', onClose, onAdd }) {
  const [name, setName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const slotLabel = role === 'staff' ? 'Staff' : 'Doctor';

  const handleSubmit = async (e) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Please enter a name.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      await onAdd(trimmed);
      onClose();
    } catch (err) {
      setError(err.message || 'Could not add member');
      setSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop spotlight-backdrop" onClick={onClose}>
      <div className="spotlight-card" onClick={(e) => e.stopPropagation()}>
        <form onSubmit={handleSubmit}>
          <div className="spotlight-row">
            <span className="spotlight-icon" aria-hidden="true">
              <UserPlus size={19} />
            </span>
            <input
              id="person-name-input"
              type="text"
              className="spotlight-input"
              placeholder={`Add ${slotLabel.toLowerCase()} name...`}
              aria-label={`${slotLabel} name`}
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoFocus
            />
            <button type="submit" className="spotlight-submit" disabled={submitting}>
              {submitting ? 'Adding...' : 'Add'}
            </button>
            <button
              type="button"
              className="icon-btn"
              onClick={onClose}
              aria-label="Close"
            >
              <X size={18} />
            </button>
          </div>
          {error && <div className="spotlight-error">{error}</div>}
        </form>
      </div>
    </div>
  );
}
