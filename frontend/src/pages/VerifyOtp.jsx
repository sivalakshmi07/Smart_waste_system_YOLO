import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const VerifyOtp = () => {
  const { verifyOtp } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [userId, setUserId] = useState('');
  const [otp, setOtp] = useState('');
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const id = params.get('user_id');
    if (id) {
      setUserId(id);
    }

    // Auto-fill fallback OTP if email lookup failed due to socket resolution issue
    if (location.state && location.state.otp_fallback) {
      setOtp(location.state.otp_fallback);
      setSuccess(`Local Sandbox: Verification OTP '${location.state.otp_fallback}' auto-filled successfully!`);
    } else if (location.state && location.state.message && location.state.message.includes('Local Fallback OTP')) {
      const match = location.state.message.match(/Local Fallback OTP:\s*(\d+)/);
      if (match && match[1]) {
        setOtp(match[1]);
        setSuccess(`Local Sandbox: Verification OTP '${match[1]}' auto-filled successfully!`);
      }
    }
  }, [location]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setLoading(true);

    if (!userId) {
      setError('User ID is missing. Please register again.');
      setLoading(false);
      return;
    }

    try {
      const result = await verifyOtp(userId, otp);
      
      if (result.pendingApproval) {
        setSuccess(result.message);
        setTimeout(() => {
          navigate('/login');
        }, 3000);
        return;
      }
      
      setSuccess('Email OTP verified successfully! Activating session...');
      
      setTimeout(() => {
        if (result.role === 'DRIVER') {
          navigate('/driver');
        } else if (result.role === 'ADMIN') {
          navigate('/admin');
        } else {
          navigate('/upload');
        }
      }, 1500);
    } catch (err) {
      setError(err.message || 'OTP verification failed. Please try again.');
      setLoading(false);
    }
  };

  return (
    <div className="bg-gradient-premium flex-center" style={{ minHeight: 'calc(100vh - 70px)', padding: '2rem' }}>
      <div className="glass-panel" style={{ width: '100%', maxWidth: '420px', padding: '2.5rem' }}>
        <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
          <h2 style={{ fontSize: '1.75rem', fontWeight: '700' }}>Verify Your Email</h2>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginTop: '0.25rem' }}>
            We have sent a 6-digit verification code to your email. Please enter it below.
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

        <form onSubmit={handleSubmit}>
          {!userId && (
            <div className="form-group">
              <label className="form-label">User Reference ID</label>
              <input
                type="text"
                className="form-input"
                value={userId}
                onChange={(e) => setUserId(e.target.value)}
                placeholder="Enter your user ID"
                required
              />
            </div>
          )}

          <div className="form-group" style={{ marginBottom: '2rem' }}>
            <label className="form-label">One-Time Password (OTP)</label>
            <input
              type="text"
              className="form-input"
              value={otp}
              onChange={(e) => setOtp(e.target.value)}
              placeholder="e.g. 123456"
              maxLength="6"
              style={{ textAlign: 'center', fontSize: '1.5rem', letterSpacing: '8px', fontWeight: 'bold' }}
              required
            />
          </div>

          <button
            type="submit"
            className="nav-btn"
            style={{ width: '100%', justifyContent: 'center', padding: '0.85rem' }}
            disabled={loading}
          >
            {loading ? 'Verifying OTP...' : 'Verify OTP'}
          </button>
        </form>
      </div>
    </div>
  );
};

export default VerifyOtp;
