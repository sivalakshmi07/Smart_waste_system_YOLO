import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import api from '../api';

const ForgotPassword = () => {
  const navigate = useNavigate();
  const [step, setStep] = useState('request'); // 'request' -> 'reset'
  const [email, setEmail] = useState('');
  const [userId, setUserId] = useState('');
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);
  const [loading, setLoading] = useState(false);

  // Step 1: Submit Email to get Code
  const handleRequestCode = async (e) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setLoading(true);

    try {
      const response = await api.post('/auth/forgot-password/', { email });
      setUserId(response.data.user_id);
      setSuccess('Verification code sent successfully to your email.');
      
      setTimeout(() => {
        setStep('reset');
        setSuccess(null);
      }, 1500);
    } catch (err) {
      console.error(err);
      setError(err.response?.data?.error || 'Failed to send recovery code. Please verify email.');
    } finally {
      setLoading(false);
    }
  };

  // Step 2: Submit Reset code and new password
  const handleResetPassword = async (e) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);

    try {
      await api.post('/auth/reset-password/', {
        user_id: userId,
        otp,
        new_password: newPassword
      });
      setSuccess('Password updated successfully! Redirecting to Login...');
      
      setTimeout(() => {
        navigate('/login');
      }, 2500);
    } catch (err) {
      console.error(err);
      setError(err.response?.data?.error || 'Failed to reset password. Please check reset code.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-gradient-premium flex-center" style={{ minHeight: 'calc(100vh - 70px)', padding: '3rem 2rem' }}>
      <div className="glass-panel" style={{ width: '100%', maxWidth: '440px', padding: '2.5rem' }}>
        
        {/* Step 1 Form: Request OTP Code */}
        {step === 'request' && (
          <div>
            <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
              <span className="badge badge-pending" style={{ fontSize: '0.75rem', padding: '0.4rem 1rem' }}>Account Recovery</span>
              <h2 style={{ fontSize: '1.75rem', fontWeight: '800', marginTop: '0.5rem' }}>Forgot Password?</h2>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginTop: '0.25rem' }}>
                Enter your registered email address and we will send a 6-digit OTP code to reset your password.
              </p>
            </div>

            {error && (
              <div className="alert alert-danger" style={{ fontSize: '0.85rem' }}>
                <div>{error}</div>
              </div>
            )}

            {success && (
              <div className="alert alert-success" style={{ fontSize: '0.85rem' }}>
                <div>{success}</div>
              </div>
            )}

            <form onSubmit={handleRequestCode} style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">Email Address</label>
                <input
                  type="email"
                  className="form-input"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="yourname@gmail.com"
                  required
                  disabled={loading}
                />
              </div>

              <button
                type="submit"
                className="nav-btn"
                style={{ width: '100%', justifyContent: 'center', padding: '0.85rem' }}
                disabled={loading || !email}
              >
                {loading ? 'Sending Code...' : 'Send Recovery Code'}
              </button>
            </form>
          </div>
        )}

        {/* Step 2 Form: Enter Code and New Password */}
        {step === 'reset' && (
          <div>
            <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
              <span className="badge badge-accepted" style={{ fontSize: '0.75rem', padding: '0.4rem 1rem' }}>Security Verification</span>
              <h2 style={{ fontSize: '1.75rem', fontWeight: '800', marginTop: '0.5rem' }}>Set New Password</h2>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginTop: '0.25rem' }}>
                Please enter the 6-digit OTP code sent to your email and select your new password.
              </p>
            </div>

            {error && (
              <div className="alert alert-danger" style={{ fontSize: '0.85rem' }}>
                <div>{error}</div>
              </div>
            )}

            {success && (
              <div className="alert alert-success" style={{ fontSize: '0.85rem' }}>
                <div>{success}</div>
              </div>
            )}

            <form onSubmit={handleResetPassword} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              
              {/* Reset OTP Code */}
              <div className="form-group">
                <label className="form-label">One-Time Password (OTP)</label>
                <input
                  type="text"
                  className="form-input"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value)}
                  placeholder="e.g. 123456"
                  maxLength="6"
                  style={{ textAlign: 'center', fontSize: '1.25rem', letterSpacing: '4px', fontWeight: 'bold' }}
                  required
                  disabled={loading}
                />
              </div>

              {/* New Password */}
              <div className="form-group">
                <label className="form-label">New Password</label>
                <input
                  type="password"
                  className="form-input"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="At least 6 characters"
                  required
                  disabled={loading}
                />
              </div>

              {/* Confirm New Password */}
              <div className="form-group" style={{ marginBottom: '1rem' }}>
                <label className="form-label">Confirm New Password</label>
                <input
                  type="password"
                  className="form-input"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Confirm password"
                  required
                  disabled={loading}
                />
              </div>

              <button
                type="submit"
                className="nav-btn"
                style={{ width: '100%', justifyContent: 'center', padding: '0.85rem' }}
                disabled={loading}
              >
                {loading ? 'Updating Password...' : 'Reset Password'}
              </button>
            </form>
          </div>
        )}

        <div style={{ textAlign: 'center', marginTop: '1.5rem', fontSize: '0.9rem', color: 'var(--text-muted)' }}>
          Remember your password?{' '}
          <Link to="/login" style={{ color: 'var(--primary)', fontWeight: '600', textDecoration: 'none' }}>
            Back to Log In
          </Link>
        </div>

      </div>
    </div>
  );
};

export default ForgotPassword;
