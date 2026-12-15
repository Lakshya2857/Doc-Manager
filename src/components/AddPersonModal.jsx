import { useState } from 'react';
import { Stethoscope, UserPlus, Users, X } from 'lucide-react';

export default function AddPersonModal({ role = 'doctor', onClose, onAdd }) {
  const [name, setName] = useState('');
  const [selectedRole, setSelectedRole] = useState(
    role === 'staff' ? 'staff' : 'doctor'
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const slotLabel = selectedRole === 'staff' ? 'Staff' : 'Doctor';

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
      await onAdd(trimmed, selectedRole);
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
          <div className="spotlight-role-bar" role="radiogroup" aria-label="Select category">
            <button
              type="button"
              className={`spotlight-role-pill ${selectedRole === 'doctor' ? 'active' : ''}`}
              onClick={() => setSelectedRole('doctor')}
            >
              <Stethoscope size={14} />
              <span>Doctor</span>
            </button>
            <button
              type="button"
              className={`spotlight-role-pill ${selectedRole === 'staff' ? 'active' : ''}`}
              onClick={() => setSelectedRole('staff')}
            >
              <Users size={14} />
              <span>Staff</span>
            </button>
          </div>

          <div className="spotlight-row">
            <span className="spotlight-icon" aria-hidden="true">
              <UserPlus size={19} />
            </span>
            <input
              id="person-name-input"
              type="text"
              className="spotlight-input"
              placeholder={`Enter ${slotLabel.toLowerCase()} name...`}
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
