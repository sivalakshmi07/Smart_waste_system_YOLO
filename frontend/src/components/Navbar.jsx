import React from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const Navbar = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const isActive = (path) => location.pathname === path;

  return (
    <nav className="navbar">
      <Link to="/" className="nav-logo">
        <svg className="nav-logo-icon" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
          <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 17.93c-3.95-.49-7-3.85-7-7.93 0-.62.08-1.21.21-1.79L9 15v1c0 1.1.9 2 2 2v1.93zm6.9-2.54c-.26-.81-1-1.39-1.9-1.39h-1v-3c0-.55-.45-1-1-1H8v-2h2c.55 0 1-.45 1-1V7h2c1.1 0 2-.9 2-2v-.41c2.93 1.19 5 4.06 5 7.41 0 2.08-.8 3.97-2.1 5.39z" />
        </svg>
        <span className="text-gradient" style={{ fontWeight: '800' }}>SmartWaste</span>
      </Link>
      
      <ul className="nav-links">
        <li>
          <Link to="/" className={`nav-link ${isActive('/') ? 'active' : ''}`}>
            Home
          </Link>
        </li>
        
        {user ? (
          <>
            {user.role === 'USER' && (
              <>
                <li>
                  <Link to="/upload" className={`nav-link ${isActive('/upload') ? 'active' : ''}`}>
                    User Dashboard
                  </Link>
                </li>
                <li>
                  <Link to="/history" className={`nav-link ${isActive('/history') ? 'active' : ''}`}>
                    My Pickups
                  </Link>
                </li>
              </>
            )}
            
            {user.role === 'DRIVER' && (
              <li>
                <Link to="/driver" className={`nav-link ${isActive('/driver') ? 'active' : ''}`}>
                  Driver Panel
                </Link>
              </li>
            )}
            
            {user.role === 'ADMIN' && (
              <li>
                <Link to="/admin" className={`nav-link ${isActive('/admin') ? 'active' : ''}`}>
                  Admin Console
                </Link>
              </li>
            )}
            
            <li style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginLeft: '1rem' }}>
              <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                Hi, <strong style={{ color: 'var(--text-main)' }}>{user.username}</strong>
              </span>
              <button onClick={handleLogout} className="nav-btn-secondary" style={{ padding: '0.4rem 0.85rem', fontSize: '0.85rem' }}>
                Logout
              </button>
            </li>
          </>
        ) : (
          <>
            <li>
              <Link to="/login" className={`nav-link ${isActive('/login') ? 'active' : ''}`}>
                Login
              </Link>
            </li>
            <li>
              <Link to="/register" className="nav-btn">
                Register
              </Link>
            </li>
          </>
        )}
      </ul>
    </nav>
  );
};

export default Navbar;
