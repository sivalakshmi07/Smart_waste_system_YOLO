import React, { useState, useEffect } from 'react';
import api from '../api';

const UserHistory = () => {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [statusFilter, setStatusFilter] = useState('ALL');

  useEffect(() => {
    fetchHistory();
  }, []);

  const fetchHistory = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await api.get('/requests/');
      setRequests(response.data);
    } catch (err) {
      console.error(err);
      setError(err.response?.data?.error || 'Failed to fetch your pickup history.');
    } finally {
      setLoading(false);
    }
  };

  const getStatusBadgeClass = (status) => {
    switch (status) {
      case 'PENDING':
        return 'badge badge-pending';
      case 'ACCEPTED':
        return 'badge badge-accepted';
      case 'COLLECTED':
        return 'badge badge-collected';
      default:
        return 'badge';
    }
  };

  const formatDate = (dateString) => {
    const options = { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' };
    return new Date(dateString).toLocaleDateString('en-US', options);
  };

  const filteredRequests = statusFilter === 'ALL'
    ? requests
    : requests.filter(req => req.status === statusFilter);

  return (
    <div className="bg-gradient-premium" style={{ minHeight: 'calc(100vh - 70px)', padding: '3rem 2rem' }}>
      <div style={{ maxWidth: '1000px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '2rem' }}>
        
        {/* Header Block */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
          <div>
            <h2 style={{ fontSize: '2rem', fontWeight: '800' }}>Your Pickup Request History</h2>
            <p style={{ color: 'var(--text-muted)' }}>Track the progress of your waste collection and recycling requests.</p>
          </div>
          
          <button onClick={fetchHistory} className="nav-btn-secondary" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            Refresh List
          </button>
        </div>

        {/* Eco Impact Analytics Widget */}
        <div className="glass-panel" style={{ padding: '1.5rem 2rem', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
            <div>
              <h3 style={{ fontSize: '1.35rem', fontWeight: '800', color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                🌍 Your Environmental Impact Score
              </h3>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                Real-time contribution of your waste segregation pickups.
              </p>
            </div>
            
            <div style={{ 
              background: requests.length < 3 ? 'rgba(52, 211, 153, 0.1)' : requests.length < 8 ? 'rgba(59, 130, 246, 0.1)' : 'rgba(251, 191, 36, 0.1)', 
              border: requests.length < 3 ? '1px solid rgba(52, 211, 153, 0.3)' : requests.length < 8 ? '1px solid rgba(59, 130, 246, 0.3)' : '1px solid rgba(251, 191, 36, 0.3)',
              borderRadius: '30px', 
              padding: '0.4rem 1.25rem', 
              fontSize: '0.85rem', 
              color: requests.length < 3 ? '#34d399' : requests.length < 8 ? '#60a5fa' : '#fbbf24',
              fontWeight: '700',
              letterSpacing: '0.5px'
            }}>
              🏆 {requests.length < 3 ? 'Eco Seedling' : requests.length < 8 ? 'Forest Guardian' : 'Planet Champion'}
            </div>
          </div>

          {/* Stats Grid */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '1rem' }}>
            <div style={{ background: 'rgba(255, 255, 255, 0.02)', border: '1px solid var(--border-light)', borderRadius: '12px', padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
              <span style={{ fontSize: '0.75rem', textTransform: 'uppercase', color: 'var(--text-muted)', fontWeight: '600', letterSpacing: '0.5px' }}>Total Pickups</span>
              <span style={{ fontSize: '1.8rem', fontWeight: '800', color: 'var(--primary)' }}>{requests.length} Request{requests.length !== 1 ? 's' : ''}</span>
            </div>
            
            <div style={{ background: 'rgba(255, 255, 255, 0.02)', border: '1px solid var(--border-light)', borderRadius: '12px', padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
              <span style={{ fontSize: '0.75rem', textTransform: 'uppercase', color: 'var(--text-muted)', fontWeight: '600', letterSpacing: '0.5px' }}>Landfill Diverted</span>
              <span style={{ fontSize: '1.8rem', fontWeight: '800', color: 'var(--secondary)' }}>{(requests.length * 1.25).toFixed(1)} kg</span>
            </div>

            <div style={{ background: 'rgba(255, 255, 255, 0.02)', border: '1px solid var(--border-light)', borderRadius: '12px', padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
              <span style={{ fontSize: '0.75rem', textTransform: 'uppercase', color: 'var(--text-muted)', fontWeight: '600', letterSpacing: '0.5px' }}>CO₂ Prevented</span>
              <span style={{ fontSize: '1.8rem', fontWeight: '800', color: '#60a5fa' }}>{(requests.length * 2.2).toFixed(1)} kg</span>
            </div>
          </div>

          {/* Motivation Bubble */}
          <div style={{ 
            background: 'rgba(43, 130, 78, 0.03)', 
            border: '1px solid rgba(43, 130, 78, 0.15)', 
            borderRadius: '8px', 
            padding: '0.75rem 1rem', 
            fontSize: '0.85rem',
            color: 'var(--text-muted)',
            lineHeight: '1.4',
            display: 'flex',
            alignItems: 'center',
            gap: '0.75rem'
          }}>
            <span style={{ fontSize: '1.5rem' }}>🌱</span>
            <span>
              {requests.length === 0 
                ? "Welcome to SmartWaste! Complete your first pickup request by uploading waste images in your Dashboard and start saving our Earth today!"
                : `Incredible! By segregating ${requests.length} curbside item${requests.length > 1 ? 's' : ''} using SmartWaste, you prevented ${(requests.length * 2.2).toFixed(1)} kg of CO₂ from polluting the atmosphere. Nature thanks you!`}
            </span>
          </div>
        </div>

        {/* Filter Controls */}
        <div className="glass-panel" style={{ padding: '1rem 1.5rem', display: 'flex', gap: '1rem', alignItems: 'center', flexWrap: 'wrap' }}>
          <span style={{ fontWeight: '600', color: 'var(--text-muted)', fontSize: '0.9rem', textTransform: 'uppercase' }}>Filter Status:</span>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            {['ALL', 'PENDING', 'ACCEPTED', 'COLLECTED'].map((filter) => (
              <button
                key={filter}
                onClick={() => setStatusFilter(filter)}
                className={statusFilter === filter ? 'nav-btn' : 'nav-btn-secondary'}
                style={{ padding: '0.4rem 1rem', fontSize: '0.85rem' }}
              >
                {filter}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <div className="alert alert-danger">
            <div>{error}</div>
          </div>
        )}

        {loading ? (
          <div className="glass-panel text-center" style={{ padding: '4rem 2rem' }}>
            <p style={{ color: 'var(--text-muted)' }}>Loading history...</p>
          </div>
        ) : filteredRequests.length === 0 ? (
          <div className="glass-panel text-center" style={{ padding: '4rem 2rem' }}>
            <h3 style={{ marginTop: '1rem', fontWeight: '700' }}>No Requests Found</h3>
            <p style={{ color: 'var(--text-muted)', marginTop: '0.25rem' }}>
              {statusFilter === 'ALL' 
                ? "You haven't requested any waste collection yet. Scan a waste image to get started!" 
                : `You don't have any requests marked as "${statusFilter}".`}
            </p>
          </div>
        ) : (
          <div className="table-wrapper">
            <table className="premium-table">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Image</th>
                  <th>Material</th>
                  <th>Suggested Disposal</th>
                  <th>Location</th>
                  <th>Date & Time</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {filteredRequests.map((req) => (
                  <tr key={req.id}>
                    <td>
                      <strong style={{ color: 'var(--secondary)', fontFamily: 'monospace' }}>#{req.id}</strong>
                    </td>
                    <td>
                      <img 
                        src={req.image_path.startsWith('http') ? req.image_path : `http://127.0.0.1:8000${req.image_path}`} 
                        alt={req.waste_type} 
                        style={{ width: '50px', height: '50px', borderRadius: 'var(--radius-sm)', objectFit: 'cover', border: '1px solid var(--border-light)' }}
                        onError={(e) => {
                          e.target.src = 'https://images.unsplash.com/photo-1532996122724-e3c354a0b15b?auto=format&fit=crop&q=80&w=100';
                        }}
                      />
                    </td>
                    <td>
                      <span style={{ fontWeight: '600', textTransform: 'capitalize' }}>{req.waste_type}</span>
                    </td>
                    <td>
                      <span style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>{req.disposal_method}</span>
                    </td>
                    <td>
                      <span style={{ fontSize: '0.9rem', maxWidth: '180px', display: 'inline-block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={req.location}>
                        {req.location}
                      </span>
                    </td>
                    <td>
                      <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>{formatDate(req.timestamp)}</span>
                    </td>
                    <td>
                      <span className={getStatusBadgeClass(req.status)}>{req.status}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

      </div>
    </div>
  );
};

export default UserHistory;
