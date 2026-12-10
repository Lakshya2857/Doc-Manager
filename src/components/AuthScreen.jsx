import { useState } from 'react';
import { Eye, EyeOff, Lock, Mail } from 'lucide-react';
import { checkEmail, loginAccount, registerAccount } from '../api';

export default function AuthScreen({ savedEmail, onAuthenticated, onClearSavedEmail }) {
  const [step, setStep] = useState(savedEmail ? 'login-password' : 'email');
  const [email, setEmail] = useState(savedEmail || '');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleEmailSubmit = async (e) => {
    e.preventDefault();
    const cleaned = email.trim().toLowerCase();
    if (!cleaned) {
      setError('Please enter your email.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const res = await checkEmail(cleaned);
      setEmail(res.email);
      setPassword('');
      setStep(res.exists ? 'login-password' : 'set-password');
    } catch (err) {
      setError(err.message || 'Could not check email');
    } finally {
      setBusy(false);
    }
  };

  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    if (!password) {
      setError('Please enter your password.');
      return;
    }
    if (step === 'set-password' && password.length < 4) {
      setError('Password must be at least 4 characters.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const data =
        step === 'set-password'
          ? await registerAccount(email, password)
          : await loginAccount(email, password);
      onAuthenticated(data);
    } catch (err) {
      setError(err.message || 'Authentication failed');
      setBusy(false);
    }
  };

  const switchEmail = () => {
    onClearSavedEmail();
    setEmail('');
    setPassword('');
    setError('');
    setStep('email');
  };

  return (
    <div className="auth-wrap view-stage">
      <div className="auth-card">
        <div className="auth-icon-badge">
          {step === 'email' ? <Mail size={22} /> : <Lock size={22} />}
        </div>

        <h1 className="auth-title">
          {step === 'email'
            ? 'Sign In'
            : step === 'set-password'
            ? 'Set Password'
            : 'Enter Password'}
        </h1>

        {step !== 'email' && (
          <div className="auth-email-pill">{email}</div>
        )}

        {error && <div className="error-banner">{error}</div>}

        {step === 'email' ? (
          <form onSubmit={handleEmailSubmit}>
            <label className="field-label" htmlFor="auth-email-input">
              Email
            </label>
            <input
              id="auth-email-input"
              type="email"
              className="text-input"
              placeholder="Enter your email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoFocus
            />
            <button type="submit" className="btn-primary auth-submit" disabled={busy}>
              {busy ? 'Checking...' : 'Continue'}
            </button>
          </form>
        ) : (
          <form onSubmit={handlePasswordSubmit}>
            <label className="field-label" htmlFor="auth-password-input">
              {step === 'set-password' ? 'Create a simple password' : 'Password'}
            </label>
            <div className="password-field">
              <input
                id="auth-password-input"
                type={showPassword ? 'text' : 'password'}
                className="text-input password-input"
                placeholder={
                  step === 'set-password' ? 'At least 4 characters' : 'Enter your password'
                }
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoFocus
              />
              <button
                type="button"
                className="password-toggle-btn"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>

            <button type="submit" className="btn-primary auth-submit" disabled={busy}>
              {busy
                ? 'Please wait...'
                : step === 'set-password'
                ? 'Set Password & Open'
                : 'Unlock'}
            </button>

            <button type="button" className="auth-link-btn" onClick={switchEmail}>
              Use a different email
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
