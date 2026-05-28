import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const Register = () => {
  const { register } = useAuth();
  const navigate = useNavigate();

  // Basic Fields
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState('USER');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  // Driver Fields
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [licenseImage, setLicenseImage] = useState(null);
  const [licensePreview, setLicensePreview] = useState(null);

  // States
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);

  const handleImageChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      setLicenseImage(file);
      setLicensePreview(URL.createObjectURL(file));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);

    const formData = new FormData();
    formData.append('username', username);
    formData.append('email', email);
    formData.append('phone', phone);
    formData.append('role', role);
    formData.append('password', password);

    if (role === 'DRIVER') {
      formData.append('vehicle_number', vehicleNumber);
      if (licenseImage) {
        formData.append('license_image', licenseImage);
      }
    }

    try {
      const response = await register(formData);
      const userId = response.user_id;
      navigate(`/verify-otp?user_id=${userId}`, {
        state: {
          message: response.message,
          otp_fallback: response.otp_fallback
        }
      });
    } catch (err) {
      console.error(err);
      if (typeof err === 'object') {
        const firstErrorKey = Object.keys(err)[0];
        const errorDetail = err[firstErrorKey];
        const displayErr = Array.isArray(errorDetail) ? errorDetail[0] : JSON.stringify(err);
        setError(`${firstErrorKey.toUpperCase()}: ${displayErr}`);
      } else {
        setError(err || 'Registration failed.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-gradient-premium flex-center" style={{ minHeight: 'calc(100vh - 70px)', padding: '3rem 2rem' }}>
      <div className="glass-panel" style={{ width: '100%', maxWidth: '520px', padding: '2.5rem' }}>
        <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
          <h2 style={{ fontSize: '1.75rem', fontWeight: '700' }}>Create Account</h2>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginTop: '0.25rem' }}>
            Register below to start scheduling waste collection.
          </p>
        </div>

        {error && (
          <div className="alert alert-danger" style={{ fontSize: '0.85rem' }}>
            <div>{error}</div>
          </div>
        )}

        <form onSubmit={handleSubmit}>
          {/* Username */}
          <div className="form-group">
            <label className="form-label">Username</label>
            <input
              type="text"
              className="form-input"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Pick a unique username"
              required
            />
          </div>

          {/* Email */}
          <div className="form-group">
            <label className="form-label">Email Address</label>
            <input
              type="email"
              className="form-input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="yourname@gmail.com"
              required
            />
          </div>

          {/* Phone */}
          <div className="form-group">
            <label className="form-label">Phone Number</label>
            <input
              type="tel"
              className="form-input"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="e.g. +91 98765 43210"
              required
            />
          </div>

          {/* Role Selection */}
          <div className="form-group">
            <label className="form-label">Account Type</label>
            <select
              className="form-select"
              value={role}
              onChange={(e) => setRole(e.target.value)}
            >
              <option value="USER">User</option>
              <option value="DRIVER">Driver</option>
            </select>
          </div>

          {/* Dynamic Driver Fields */}
          {role === 'DRIVER' && (
            <div style={{ padding: '1.25rem', border: '1px solid rgba(43, 130, 78, 0.2)', borderRadius: 'var(--radius-sm)', background: 'rgba(43, 130, 78, 0.02)', margin: '1.5rem 0', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <h4 className="text-gradient" style={{ fontSize: '1rem', fontWeight: '700', marginBottom: '0.25rem' }}>Vehicle Details</h4>
              
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">Vehicle Registration Number</label>
                <input
                  type="text"
                  className="form-input"
                  value={vehicleNumber}
                  onChange={(e) => setVehicleNumber(e.target.value)}
                  placeholder="e.g. MH-12-AB-1234"
                  required={role === 'DRIVER'}
                />
              </div>

              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">Driving License Photo</label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleImageChange}
                  style={{ display: 'none' }}
                  id="license-file"
                  required={role === 'DRIVER'}
                />
                <label
                  htmlFor="license-file"
                  className="nav-btn-secondary"
                  style={{ cursor: 'pointer', textAlign: 'center', display: 'block', padding: '0.75rem' }}
                >
                  {licenseImage ? 'Change License Photo' : 'Upload License Photo'}
                </label>
                
                {licensePreview && (
                  <div style={{ marginTop: '0.5rem', textAlign: 'center' }}>
                    <img
                      src={licensePreview}
                      alt="License Preview"
                      style={{ maxWidth: '100%', maxHeight: '120px', borderRadius: '4px', border: '1px solid var(--border-light)' }}
                    />
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Password */}
          <div className="grid-2" style={{ gap: '1rem', marginBottom: '2rem' }}>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">Password</label>
              <input
                type="password"
                className="form-input"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password"
                required
              />
            </div>
            
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">Confirm Password</label>
              <input
                type="password"
                className="form-input"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Confirm"
                required
              />
            </div>
          </div>

          <button
            type="submit"
            className="nav-btn"
            style={{ width: '100%', justifyContent: 'center', padding: '0.85rem' }}
            disabled={loading}
          >
            {loading ? 'Registering Account...' : 'Create Account'}
          </button>
        </form>

        <div style={{ textAlign: 'center', marginTop: '1.5rem', fontSize: '0.9rem', color: 'var(--text-muted)' }}>
          Already have an account?{' '}
          <Link to="/login" style={{ color: 'var(--primary)', fontWeight: '600', textDecoration: 'none' }}>
            Log In
          </Link>
        </div>
      </div>
    </div>
  );
};

export default Register;
