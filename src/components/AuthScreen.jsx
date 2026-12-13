import { useState } from 'react';
import { ArrowRight, Eye, EyeOff, Lock, Mail } from 'lucide-react';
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
      <div className="auth-minimal">
        <div className="auth-top">
          <div className="auth-mark" aria-hidden="true">
            {step === 'email' ? <Mail size={19} /> : <Lock size={19} />}
          </div>
          <h1 className="auth-heading">
            {step === 'email'
              ? 'Sign in'
              : step === 'set-password'
              ? 'Create password'
              : 'Welcome back'}
          </h1>
          <p className="auth-sub">
            {step === 'email'
              ? 'Sync documents across your devices'
              : step === 'set-password'
              ? 'Set a simple password (4+ characters)'
              : 'Enter your password to unlock'}
          </p>
        </div>

        {step !== 'email' && (
          <div className="auth-account-bar">
            <span className="auth-email-text">{email}</span>
            <button type="button" className="auth-switch-btn" onClick={switchEmail}>
              Switch
            </button>
          </div>
        )}

        {error && <div className="error-banner">{error}</div>}

        {step === 'email' ? (
          <form onSubmit={handleEmailSubmit} className="auth-form">
            <div className="minimal-input-group">
              <input
                id="auth-email-input"
                type="email"
                className="minimal-input"
                placeholder="name@example.com"
                aria-label="Email address"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoFocus
              />
            </div>
            <button type="submit" className="btn-primary auth-submit" disabled={busy}>
              <span>{busy ? 'Checking...' : 'Continue'}</span>
              {!busy && <ArrowRight size={17} />}
            </button>
          </form>
        ) : (
          <form onSubmit={handlePasswordSubmit} className="auth-form">
            <div className="minimal-input-group">
              <input
                id="auth-password-input"
                type={showPassword ? 'text' : 'password'}
                className="minimal-input has-trailing"
                placeholder={
                  step === 'set-password' ? 'Create password' : 'Enter password'
                }
                aria-label="Password"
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
                {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>

            <button type="submit" className="btn-primary auth-submit" disabled={busy}>
              <span>
                {busy
                  ? 'Unlocking...'
                  : step === 'set-password'
                  ? 'Set Password & Open'
                  : 'Unlock'}
              </span>
              {!busy && <ArrowRight size={17} />}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
