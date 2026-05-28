import React, { useState, useEffect } from 'react';
import api from '../api';
import { useAuth } from '../context/AuthContext';

const DriverDashboard = () => {
  const { user } = useAuth();
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [successMsg, setSuccessMsg] = useState(null);
  const [activeTab, setActiveTab] = useState('available');

  useEffect(() => {
    fetchDriverRequests();
    
    // Silent polling for real-time live coordinate updates every 5 seconds
    const interval = setInterval(() => {
      fetchDriverRequestsSilent();
    }, 5000);

    return () => clearInterval(interval);
  }, []);

  const fetchDriverRequestsSilent = async () => {
    try {
      const response = await api.get('/requests/');
      setRequests(response.data);
    } catch (err) {
      console.error('Silent location refresh failed', err);
    }
  };

  const fetchDriverRequests = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await api.get('/requests/');
      setRequests(response.data);
    } catch (err) {
      console.error(err);
      setError(err.response?.data?.error || 'Failed to fetch jobs list.');
    } finally {
      setLoading(false);
    }
  };

  const getConsolidatedRequests = (rawRequests) => {
    const consolidated = [];
    
    rawRequests.forEach(req => {
      const reqTime = new Date(req.timestamp).getTime();
      
      const group = consolidated.find(g => 
        g.customer_name === req.customer_name &&
        g.location === req.location &&
        g.status === req.status &&
        g.driver_name === req.driver_name &&
        Math.abs(new Date(g.timestamp).getTime() - reqTime) < 5 * 60 * 1000
      );
      
      if (group) {
        group.ids.push(req.id);
        group.waste_types.push(req.waste_type);
        group.disposal_methods.push(req.disposal_method);
        if (req.image_path && !group.image_paths.includes(req.image_path)) {
          group.image_paths.push(req.image_path);
        }
      } else {
        consolidated.push({
          ...req,
          ids: [req.id],
          waste_types: [req.waste_type],
          disposal_methods: [req.disposal_method],
          image_paths: [req.image_path || '']
        });
      }
    });
    
    return consolidated;
  };

  const consolidatedRequests = getConsolidatedRequests(requests);

  const handleAcceptJob = async (group) => {
    setError(null);
    setSuccessMsg(null);
    setLoading(true);
    try {
      // Accept all request IDs in the group concurrently
      await Promise.all(group.ids.map(id => api.post(`/requests/${id}/accept/`)));
      setSuccessMsg(`Collection batch for ${group.customer_name} successfully claimed and added to your active route.`);
      fetchDriverRequests();
    } catch (err) {
      console.error(err);
      setError(err.response?.data?.error || 'Could not claim job.');
    } finally {
      setLoading(false);
    }
  };

  const handleCompleteJob = async (group) => {
    setError(null);
    setSuccessMsg(null);
    setLoading(true);
    try {
      // Complete all request IDs in the group concurrently
      await Promise.all(group.ids.map(id => api.post(`/requests/${id}/complete/`)));
      setSuccessMsg(`Collection batch for ${group.customer_name} marked as Completed. Your wallet has been credited with ₹ 37.50.`);
      fetchDriverRequests();
    } catch (err) {
      console.error(err);
      setError(err.response?.data?.error || 'Could not complete job.');
    } finally {
      setLoading(false);
    }
  };

  // Filter requests based on status and assigned driver
  const availablePickups = consolidatedRequests.filter(req => req.status === 'PENDING');
  const activeClaims = consolidatedRequests.filter(req => 
    req.status === 'ACCEPTED' && 
    (Number(req.assigned_driver) === Number(user.id) || req.driver_name === user.username)
  );
  const completedClaims = consolidatedRequests.filter(req => 
    req.status === 'COLLECTED' && 
    (Number(req.assigned_driver) === Number(user.id) || req.driver_name === user.username)
  );

  // Compute exact earnings (25% of ₹ 150 = ₹ 37.50 per request batch collected)
  const ratePerPickup = 37.5;
  const totalEarnings = completedClaims.length * ratePerPickup;

  const formatDate = (dateString) => {
    const options = { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' };
    return new Date(dateString).toLocaleDateString('en-US', options);
  };

  return (
    <div className="bg-gradient-premium" style={{ minHeight: 'calc(100vh - 70px)', padding: '3rem 2rem' }}>
      <div style={{ maxWidth: '1100px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '2rem' }}>
        
        {/* Header Block */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
          <div>
            <h2 style={{ fontSize: '2rem', fontWeight: '800' }}>Driver Console</h2>
            <p style={{ color: 'var(--text-muted)' }}>Claim pending jobs, manage your active route, and track your recycling payouts.</p>
          </div>
          
          <button onClick={fetchDriverRequests} className="nav-btn-secondary" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.9rem' }}>
            <svg style={{ width: '16px', height: '16px', fill: 'none', stroke: 'currentColor', strokeWidth: 2 }} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0l3.181 3.183a8.25 8.25 0 0013.803-3.7M4.031 9.865a8.25 8.25 0 0113.803-3.7l3.181 3.182m0-4.991v4.99" />
            </svg>
            Refresh
          </button>
        </div>

        {/* Info Grid with Earnings statistics */}
        <div className="stats-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1.25rem' }}>
          <div className="stat-card">
            <div>
              <div className="stat-label">Available Pickups</div>
              <div className="stat-number" style={{ color: 'var(--accent)' }}>{availablePickups.length}</div>
            </div>
            <div className="stat-icon gold">
              <svg style={{ width: '24px', height: '24px', fill: 'none', stroke: 'currentColor', strokeWidth: 2 }} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 18.75a1.5 1.5 0 01-3 0m3 0a1.5 1.5 0 00-3 0m3 0h6m-9 0H3.375a1.125 1.125 0 01-1.125-1.125V14.25m17.25 4.5a1.5 1.5 0 01-3 0m3 0a1.5 1.5 0 00-3 0m3 0h1.125c.621 0 1.129-.504 1.09-1.124l-.847-13.485c-.072-1.14-1.017-2.006-2.167-2.006H13.5m.75 12h-3m3 0a1.5 1.5 0 01-3 0m3 0a1.5 1.5 0 00-3 0m-9.75 0h9.75" />
              </svg>
            </div>
          </div>
          
          <div className="stat-card">
            <div>
              <div className="stat-label">Active Route</div>
              <div className="stat-number" style={{ color: 'var(--secondary)' }}>{activeClaims.length}</div>
            </div>
            <div className="stat-icon cyan">
              <svg style={{ width: '24px', height: '24px', fill: 'none', stroke: 'currentColor', strokeWidth: 2 }} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 10.5a3 3 0 11-6 0 3 3 0 016 0z" />
                <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1115 0z" />
              </svg>
            </div>
          </div>

          <div className="stat-card" style={{ border: '1px solid var(--border-light)' }}>
            <div>
              <div className="stat-label">Pickups Completed</div>
              <div className="stat-number" style={{ color: 'var(--primary)', fontWeight: '800' }}>{completedClaims.length}</div>
            </div>
            <div className="stat-icon" style={{ background: 'rgba(20, 184, 166, 0.12)', color: 'var(--primary)' }}>
              <svg style={{ width: '24px', height: '24px', fill: 'none', stroke: 'currentColor', strokeWidth: 2 }} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
          </div>

          <div className="stat-card" style={{ border: '2px solid rgba(43, 130, 78, 0.15)', background: 'rgba(43, 130, 78, 0.02)' }}>
            <div>
              <div className="stat-label">My Payout Earnings</div>
              <div className="stat-number text-gradient" style={{ fontWeight: '800' }}>₹ {totalEarnings.toFixed(2)}</div>
            </div>
            <div className="stat-icon" style={{ background: 'rgba(43, 130, 78, 0.12)' }}>
              <svg style={{ width: '24px', height: '24px', fill: 'none', stroke: 'currentColor', strokeWidth: 2 }} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v12m-3-2.818l.251.11a3.375 3.375 0 004.496-4.497.75.75 0 01.513-.966l.22-.058A3.375 3.375 0 0013.25 3.518H12" />
              </svg>
            </div>
          </div>
        </div>

        {error && (
          <div className="alert alert-danger">
            <div>{error}</div>
          </div>
        )}

        {successMsg && (
          <div className="alert alert-success">
            <div>{successMsg}</div>
          </div>
        )}

        {/* Tab Controls */}
        <div className="glass-panel" style={{ padding: '0.75rem 1rem', display: 'flex', gap: '1rem' }}>
          <button
            onClick={() => setActiveTab('available')}
            className={activeTab === 'available' ? 'nav-btn' : 'nav-btn-secondary'}
            style={{ flex: 1, padding: '0.75rem', justifyContent: 'center' }}
          >
            Available Pickups ({availablePickups.length})
          </button>
          
          <button
            onClick={() => setActiveTab('active')}
            className={activeTab === 'active' ? 'nav-btn' : 'nav-btn-secondary'}
            style={{ flex: 1, padding: '0.75rem', justifyContent: 'center' }}
          >
            My Active Route ({activeClaims.length})
          </button>
        </div>

        {loading ? (
          <div className="glass-panel text-center" style={{ padding: '4rem 2rem' }}>
            <p style={{ color: 'var(--text-muted)' }}>Loading pickups...</p>
          </div>
        ) : activeTab === 'available' ? (
          /* AVAILABLE JOBS TABLE/CARDS */
          availablePickups.length === 0 ? (
            <div className="glass-panel text-center" style={{ padding: '4rem 2rem' }}>
              <h3 style={{ marginTop: '1rem', fontWeight: '700' }}>No Pending Collections</h3>
              <p style={{ color: 'var(--text-muted)', marginTop: '0.25rem' }}>All waste pickup requests are claimed. Check back later.</p>
            </div>
          ) : (
            <div className="table-wrapper">
              <table className="premium-table">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Image</th>
                    <th>Customer Name</th>
                    <th>Material Type</th>
                    <th>Suggested Disposal</th>
                    <th>Route Details</th>
                    <th>Estimated Share</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {availablePickups.map((req) => {
                    const uniqueTypes = [...new Set(req.waste_types.map(t => t.charAt(0).toUpperCase() + t.slice(1).toLowerCase()))].join(', ');
                    const uniqueDisposals = [...new Set(req.disposal_methods)].join(', ');
                    return (
                      <tr key={req.id}>
                        <td>
                          <div style={{ display: 'flex', flexDirection: 'column' }}>
                            <strong style={{ color: 'var(--accent)', fontFamily: 'monospace' }}>#{req.id}</strong>
                            <span style={{ fontSize: '0.65rem', color: 'var(--text-muted)', fontWeight: 'bold', textTransform: 'uppercase', marginTop: '2px', background: 'rgba(202, 138, 4, 0.06)', padding: '2px 6px', borderRadius: '4px', textAlign: 'center' }}>
                              Batch ({req.ids.length}x)
                            </span>
                          </div>
                        </td>
                        <td>
                          <div style={{ position: 'relative', width: '50px', height: '50px' }}>
                            <img 
                              src={req.image_path.startsWith('http') ? req.image_path : `http://127.0.0.1:8000${req.image_path}`} 
                              alt={req.waste_type} 
                              style={{ width: '100%', height: '100%', borderRadius: 'var(--radius-sm)', objectFit: 'cover', border: '1px solid var(--border-light)' }}
                            />
                            {req.ids.length > 1 && (
                              <span style={{
                                position: 'absolute',
                                bottom: '-4px',
                                right: '-4px',
                                background: 'var(--primary)',
                                color: 'white',
                                fontSize: '0.65rem',
                                fontWeight: '800',
                                padding: '2px 6px',
                                borderRadius: '10px',
                                border: '2px solid #ffffff',
                                boxShadow: '0 2px 6px rgba(0,0,0,0.1)'
                              }}>
                                x{req.ids.length}
                              </span>
                            )}
                          </div>
                        </td>
                        <td>
                          <div style={{ display: 'flex', flexDirection: 'column' }}>
                            <span style={{ fontWeight: '600', color: 'var(--text-main)' }}>{req.customer_name || 'Citizen'}</span>
                            {req.customer_phone && <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{req.customer_phone}</span>}
                          </div>
                        </td>
                        <td><span style={{ fontWeight: '600' }}>{uniqueTypes || 'N/A'}</span></td>
                        <td><span style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>{uniqueDisposals || 'N/A'}</span></td>
                        <td>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', minWidth: '220px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                              <svg style={{ width: '16px', height: '16px', fill: 'none', stroke: 'var(--primary)', strokeWidth: '2', flexShrink: 0 }} viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M15 10.5a3 3 0 11-6 0 3 3 0 016 0z" />
                                <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1115 0z" />
                              </svg>
                              <span style={{ fontSize: '0.85rem', fontWeight: '600', color: 'var(--text-main)' }}>
                                <span style={{ color: 'var(--primary)', fontSize: '0.75rem', textTransform: 'uppercase', marginRight: '4px' }}>Pickup:</span>
                                <a 
                                  href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(req.location)}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  style={{ color: 'var(--primary)', textDecoration: 'underline' }}
                                  title="Click to view on Google Maps"
                                >
                                  {req.location} 🗺️
                                </a>
                              </span>
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                              <svg style={{ width: '16px', height: '16px', fill: 'none', stroke: 'var(--secondary)', strokeWidth: '2', flexShrink: 0 }} viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 21v-4.875c0-.621.504-1.125 1.125-1.125h5.25c.621 0 1.125.504 1.125 1.125V21m0 0h4.5V3.545M12.75 21h7.5V10.75M2.25 21h1.5m18 0h-18M2.25 9l4.5-1.636M18.75 3l-1.5.545m0 6.205l3 1m1.5-1.5l-3-1m-3.182-3l2.909-1M9 6.75h.008v.008H9V6.75zm3 0h.008v.008H12V6.75zm3 0h.008v.008H15V6.75zm-6 3h.008v.008H9V9.75zm3 0h.008v.008H12V9.75zm3 0h.008v.008H15V9.75zm-6 3h.008v.008H9v-.008zm3 0h.008v.008H12v-.008zm3 0h.008v.008H15v-.008zm-6 3h.008v.008H9v-.008zm3 0h.008v.008H12v-.008zm3 0h.008v.008H15v-.008z" />
                              </svg>
                              <span style={{ fontSize: '0.85rem', fontWeight: '600', color: 'var(--text-main)' }}>
                                <span style={{ color: 'var(--secondary)', fontSize: '0.75rem', textTransform: 'uppercase', marginRight: '4px' }}>Drop-off:</span>
                                Municipal Material Collection Facility
                              </span>
                            </div>
                          </div>
                        </td>
                        <td><strong style={{ color: 'var(--primary)' }}>₹ 37.50</strong> <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>(25%)</span></td>
                        <td>
                          <button
                            onClick={() => handleAcceptJob(req)}
                            className="nav-btn"
                            style={{ 
                              padding: '0.45rem 1rem', 
                              fontSize: '0.85rem'
                            }}
                            title="Accept this pickup batch"
                          >
                            Accept Pickup
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )
        ) : (
          /* ACTIVE JOBS TABLE/CARDS */
          activeClaims.length === 0 ? (
            <div className="glass-panel text-center" style={{ padding: '4rem 2rem' }}>
              <h3 style={{ marginTop: '1rem', fontWeight: '700' }}>No Active Route Claims</h3>
              <p style={{ color: 'var(--text-muted)', marginTop: '0.25rem' }}>Select and accept a pending job from the "Available Pickups" list to start.</p>
            </div>
          ) : (
            <div className="table-wrapper">
              <table className="premium-table">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Image</th>
                    <th>Customer Name</th>
                    <th>Material Type</th>
                    <th>Suggested Disposal</th>
                    <th>Route Details (Pickup → Drop-off)</th>
                    <th>Collection Share</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {activeClaims.map((req) => {
                    const uniqueTypes = [...new Set(req.waste_types.map(t => t.charAt(0).toUpperCase() + t.slice(1).toLowerCase()))].join(', ');
                    const uniqueDisposals = [...new Set(req.disposal_methods)].join(', ');
                    return (
                      <tr key={req.id}>
                        <td>
                          <div style={{ display: 'flex', flexDirection: 'column' }}>
                            <strong style={{ color: 'var(--secondary)', fontFamily: 'monospace' }}>#{req.id}</strong>
                            <span style={{ fontSize: '0.65rem', color: 'var(--text-muted)', fontWeight: 'bold', textTransform: 'uppercase', marginTop: '2px', background: 'rgba(15, 118, 110, 0.06)', padding: '2px 6px', borderRadius: '4px', textAlign: 'center' }}>
                              Batch ({req.ids.length}x)
                            </span>
                          </div>
                        </td>
                        <td>
                          <div style={{ position: 'relative', width: '50px', height: '50px' }}>
                            <img 
                              src={req.image_path.startsWith('http') ? req.image_path : `http://127.0.0.1:8000${req.image_path}`} 
                              alt={req.waste_type} 
                              style={{ width: '100%', height: '100%', borderRadius: 'var(--radius-sm)', objectFit: 'cover', border: '1px solid var(--border-light)' }}
                            />
                            {req.ids.length > 1 && (
                              <span style={{
                                position: 'absolute',
                                bottom: '-4px',
                                right: '-4px',
                                background: 'var(--secondary)',
                                color: 'white',
                                fontSize: '0.65rem',
                                fontWeight: '800',
                                padding: '2px 6px',
                                borderRadius: '10px',
                                border: '2px solid #ffffff',
                                boxShadow: '0 2px 6px rgba(0,0,0,0.1)'
                              }}>
                                x{req.ids.length}
                              </span>
                            )}
                          </div>
                        </td>
                        <td>
                          <div style={{ display: 'flex', flexDirection: 'column' }}>
                            <span style={{ fontWeight: '600', color: 'var(--text-main)' }}>{req.customer_name || 'Citizen'}</span>
                            {req.customer_phone && <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{req.customer_phone}</span>}
                          </div>
                        </td>
                        <td><span style={{ fontWeight: '600' }}>{uniqueTypes || 'N/A'}</span></td>
                        <td><span style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>{uniqueDisposals || 'N/A'}</span></td>
                        <td>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem', padding: '0.65rem 0.95rem', background: 'rgba(15, 118, 110, 0.03)', borderLeft: '4px solid var(--secondary)', borderRadius: '4px', minWidth: '240px' }}>
                            {/* Pickup Info */}
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                              <svg style={{ width: '16px', height: '16px', fill: 'none', stroke: 'var(--primary)', strokeWidth: '2', flexShrink: 0 }} viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M15 10.5a3 3 0 11-6 0 3 3 0 016 0z" />
                                <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1115 0z" />
                              </svg>
                              <div style={{ fontSize: '0.9rem', fontWeight: '500', color: 'var(--text-main)', textAlign: 'left' }}>
                                <strong style={{ color: 'var(--primary)', fontSize: '0.75rem', textTransform: 'uppercase', marginRight: '4px', display: 'block' }}>Pickup from:</strong>
                                <a 
                                  href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(req.location)}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  style={{ color: 'var(--primary)', textDecoration: 'underline' }}
                                  title="Click to view on Google Maps"
                                >
                                  {req.location} 🗺️
                                </a>
                              </div>
                            </div>
                            
                            {/* Dotted connector line */}
                            <div style={{ borderLeft: '2px dotted var(--secondary)', height: '12px', marginLeft: '7px' }}></div>
                            
                            {/* Drop-off Info */}
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                              <svg style={{ width: '16px', height: '16px', fill: 'none', stroke: 'var(--secondary)', strokeWidth: '2', flexShrink: 0 }} viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 21v-4.875c0-.621.504-1.125 1.125-1.125h5.25c.621 0 1.125.504 1.125 1.125V21m0 0h4.5V3.545M12.75 21h7.5V10.75M2.25 21h1.5m18 0h-18M2.25 9l4.5-1.636M18.75 3l-1.5.545m0 6.205l3 1m1.5-1.5l-3-1m-3.182-3l2.909-1M9 6.75h.008v.008H9V6.75zm3 0h.008v.008H12V6.75zm3 0h.008v.008H15V6.75zm-6 3h.008v.008H9V9.75zm3 0h.008v.008H12V9.75zm3 0h.008v.008H15V9.75zm-6 3h.008v.008H9v-.008zm3 0h.008v.008H12v-.008zm3 0h.008v.008H15v-.008zm-6 3h.008v.008H9v-.008zm3 0h.008v.008H12v-.008zm3 0h.008v.008H15v-.008z" />
                              </svg>
                              <div style={{ fontSize: '0.9rem', fontWeight: '500', color: 'var(--text-main)', textAlign: 'left' }}>
                                <strong style={{ color: 'var(--secondary)', fontSize: '0.75rem', textTransform: 'uppercase', marginRight: '4px', display: 'block' }}>Drop-off to:</strong>
                                Municipal Material Collection Facility
                              </div>
                            </div>
                          </div>
                        </td>
                        <td><strong style={{ color: 'var(--primary)' }}>₹ 37.50</strong> <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>(25% cut)</span></td>
                        <td>
                          <button
                            onClick={() => handleCompleteJob(req)}
                            className="nav-btn"
                            style={{ padding: '0.45rem 1rem', fontSize: '0.85rem', background: 'linear-gradient(135deg, var(--secondary) 0%, #0891b2 100%)' }}
                          >
                            Collected
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )
        )}

        {/* Completed collections log showing what driver received */}
        {completedClaims.length > 0 && (
          <div className="glass-panel" style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginTop: '1rem' }}>
            <h3 style={{ fontSize: '1.25rem', fontWeight: '700' }}>Completed Payout Transactions</h3>
            <div className="table-wrapper">
              <table className="premium-table">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Customer Name</th>
                    <th>Material Collected</th>
                    <th>Location</th>
                    <th>Base Fee Paid</th>
                    <th>Payout Disbursed (25%)</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {completedClaims.map((req) => {
                    const uniqueTypes = [...new Set(req.waste_types.map(t => t.charAt(0).toUpperCase() + t.slice(1).toLowerCase()))].join(', ');
                    return (
                      <tr key={req.id}>
                        <td><strong style={{ color: 'var(--text-muted)', fontFamily: 'monospace' }}>#{req.id}</strong></td>
                        <td><span style={{ fontWeight: '600', color: 'var(--text-main)' }}>{req.customer_name || 'Citizen'}</span></td>
                        <td><span style={{ textTransform: 'capitalize', fontWeight: '500' }}>{uniqueTypes || 'N/A'}</span></td>
                        <td><span style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>{req.location}</span></td>
                        <td><span>₹ 150.00</span></td>
                        <td><strong style={{ color: 'var(--primary)' }}>+ ₹ 37.50</strong></td>
                        <td><span className="badge badge-collected" style={{ fontSize: '0.7rem' }}>Collected & Paid</span></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

      </div>
    </div>
  );
};

export default DriverDashboard;
