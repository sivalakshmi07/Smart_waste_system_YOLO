import React, { useState, useEffect } from 'react';
import api from '../api';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  ArcElement,
  Title,
  Tooltip,
  Legend
} from 'chart.js';
import { Doughnut, Line, Bar } from 'react-chartjs-2';

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  ArcElement,
  Title,
  Tooltip,
  Legend
);

const AdminDashboard = () => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Driver Management States
  const [activeTab, setActiveTab] = useState('overview'); // 'overview', 'requests', 'drivers'
  const [drivers, setDrivers] = useState([]);
  const [driversLoading, setDriversLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);

  useEffect(() => {
    fetchAnalytics();
    fetchDrivers();
  }, []);

  const fetchAnalytics = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await api.get('/admin/analytics/');
      setData(response.data);
    } catch (err) {
      console.error(err);
      setError(err.response?.data?.error || 'Failed to fetch admin analytics data.');
    } finally {
      setLoading(false);
    }
  };

  const fetchDrivers = async () => {
    setDriversLoading(true);
    try {
      const response = await api.get('/admin/drivers/');
      setDrivers(response.data);
    } catch (err) {
      console.error('Failed to fetch drivers list:', err);
    } finally {
      setDriversLoading(false);
    }
  };

  const handleApproveDriver = async (id) => {
    setActionLoading(true);
    try {
      await api.post(`/admin/drivers/${id}/approve/`);
      await fetchDrivers();
      await fetchAnalytics();
    } catch (err) {
      alert(err.response?.data?.error || 'Failed to approve driver');
    } finally {
      setActionLoading(false);
    }
  };

  const handleRejectDriver = async (id) => {
    if (!window.confirm('Are you sure you want to reject/remove this driver?')) return;
    setActionLoading(true);
    try {
      await api.post(`/admin/drivers/${id}/reject/`);
      await fetchDrivers();
      await fetchAnalytics();
    } catch (err) {
      alert(err.response?.data?.error || 'Failed to reject/remove driver');
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="bg-gradient-premium flex-center" style={{ minHeight: 'calc(100vh - 70px)', flexDirection: 'column', gap: '1rem' }}>
        <svg style={{ width: '48px', height: '48px', animation: 'spin 1.5s linear infinite', stroke: 'var(--primary)', fill: 'none', strokeWidth: '2' }} viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0l3.181 3.183a8.25 8.25 0 0013.803-3.7M4.031 9.865a8.25 8.25 0 0113.803-3.7l3.181 3.182m0-4.991v4.99" />
        </svg>
        <p style={{ color: 'var(--text-muted)' }}>Loading analytics dashboard...</p>
        <style>{`
          @keyframes spin {
            0% { transform: rotate(0deg); }
            100% { transform: rotate(360deg); }
          }
        `}</style>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="bg-gradient-premium" style={{ minHeight: 'calc(100vh - 70px)', padding: '3rem 2rem' }}>
        <div className="glass-panel text-center" style={{ maxWidth: '600px', margin: '0 auto', padding: '3rem 2rem' }}>
          <svg style={{ width: '48px', height: '48px', stroke: 'var(--danger)', strokeWidth: '2', fill: 'none', margin: '0 auto' }} viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
          </svg>
          <h2 style={{ marginTop: '1.5rem', fontWeight: '800' }}>Access Denied or Connection Failure</h2>
          <p style={{ color: 'var(--text-muted)', marginTop: '0.5rem' }}>{error || "An unexpected error occurred while loading dashboard metrics."}</p>
          <button onClick={fetchAnalytics} className="nav-btn" style={{ marginTop: '1.5rem' }}>Try Again</button>
        </div>
      </div>
    );
  }

  const { general_stats, financial_stats, waste_distribution, status_distribution, collection_trend, recent_requests } = data;

  // Chart 1: Waste Type Doughnut
  const wasteLabels = Object.keys(waste_distribution).map(k => k.charAt(0).toUpperCase() + k.slice(1));
  const wasteCounts = Object.values(waste_distribution);
  
  const wasteChartData = {
    labels: wasteLabels.length ? wasteLabels : ['No data'],
    datasets: [{
      data: wasteCounts.length ? wasteCounts : [1],
      backgroundColor: [
        'rgba(43, 130, 78, 0.7)',   // Leaf green
        'rgba(15, 118, 110, 0.7)',  // Teal
        'rgba(202, 138, 4, 0.7)',   // Gold
        'rgba(220, 38, 38, 0.7)',   // Red
        'rgba(147, 51, 234, 0.7)',  // Purple
        'rgba(100, 116, 139, 0.7)', // Slate
      ],
      borderColor: 'rgba(255, 255, 255, 0.95)',
      borderWidth: 2,
    }]
  };

  // Chart 2: Daily Collection Trend Bar/Line
  const trendLabels = collection_trend.map(t => t.date);
  const trendCounts = collection_trend.map(t => t.count);

  const trendChartData = {
    labels: trendLabels.length ? trendLabels : ['Today'],
    datasets: [{
      label: 'Collections Processed',
      data: trendCounts.length ? trendCounts : [0],
      fill: true,
      borderColor: 'rgba(15, 118, 110, 0.85)',
      backgroundColor: 'rgba(15, 118, 110, 0.08)',
      tension: 0.4,
      pointBackgroundColor: '#0f766e',
      pointBorderColor: '#fff',
      pointHoverRadius: 6
    }]
  };

  // Chart 3: Status Breakdown
  const statusChartData = {
    labels: ['Pending', 'Accepted', 'Collected'],
    datasets: [{
      label: 'Request Status Count',
      data: [status_distribution.PENDING, status_distribution.ACCEPTED, status_distribution.COLLECTED],
      backgroundColor: [
        'rgba(202, 138, 4, 0.7)',
        'rgba(15, 118, 110, 0.7)',
        'rgba(43, 130, 78, 0.7)'
      ],
      borderWidth: 0,
      borderRadius: 4
    }]
  };

  const chartOptions = {
    responsive: true,
    plugins: {
      legend: {
        labels: {
          color: '#64748b',
          font: { family: 'Outfit' }
        }
      }
    },
    scales: {
      y: {
        grid: { color: 'rgba(0, 0, 0, 0.04)' },
        ticks: { color: '#64748b', font: { family: 'Outfit' } }
      },
      x: {
        grid: { color: 'rgba(0, 0, 0, 0.04)' },
        ticks: { color: '#64748b', font: { family: 'Outfit' } }
      }
    }
  };

  const getStatusBadge = (status) => {
    switch (status) {
      case 'PENDING': return <span className="badge badge-pending">PENDING</span>;
      case 'ACCEPTED': return <span className="badge badge-accepted">ACCEPTED</span>;
      case 'COLLECTED': return <span className="badge badge-collected">COLLECTED</span>;
      default: return <span className="badge">{status}</span>;
    }
  };

  return (
    <div className="bg-gradient-premium" style={{ minHeight: 'calc(100vh - 70px)', padding: '3rem 2rem' }}>
      <div style={{ maxWidth: '1200px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '2.5rem' }}>
        
        {/* Header Block */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
          <div>
            <h2 style={{ fontSize: '2rem', fontWeight: '800' }}>Admin Dashboard</h2>
            <p style={{ color: 'var(--text-muted)' }}>Overview of waste requests, user activity, driver status, and collection analytics.</p>
          </div>
          
          <button onClick={() => { fetchAnalytics(); fetchDrivers(); }} className="nav-btn" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <svg style={{ width: '16px', height: '16px', fill: 'none', stroke: 'currentColor', strokeWidth: 2 }} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0l3.181 3.183a8.25 8.25 0 0013.803-3.7M4.031 9.865a8.25 8.25 0 0113.803-3.7l3.181 3.182m0-4.991v4.99" />
            </svg>
            Refresh Data
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="checkout-tabs" style={{ marginBottom: '1rem', width: '100%', maxWidth: '600px' }}>
          <button 
            type="button"
            className={`checkout-tab ${activeTab === 'overview' ? 'active' : ''}`}
            onClick={() => setActiveTab('overview')}
            style={{ flex: 1, textAlign: 'center' }}
          >
            System Overview
          </button>
          <button 
            type="button"
            className={`checkout-tab ${activeTab === 'requests' ? 'active' : ''}`}
            onClick={() => setActiveTab('requests')}
            style={{ flex: 1, textAlign: 'center', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '0.5rem' }}
          >
            Driver Requests
            {drivers.filter(d => !d.approved).length > 0 && (
              <span style={{ background: '#ef4444', color: 'white', fontSize: '0.75rem', padding: '0.15rem 0.5rem', borderRadius: '10px', fontWeight: 'bold' }}>
                {drivers.filter(d => !d.approved).length}
              </span>
            )}
          </button>
          <button 
            type="button"
            className={`checkout-tab ${activeTab === 'drivers' ? 'active' : ''}`}
            onClick={() => setActiveTab('drivers')}
            style={{ flex: 1, textAlign: 'center' }}
          >
            Active Drivers
          </button>
        </div>

        {/* TAB 1: System Overview */}
        {activeTab === 'overview' && (
          <>
            {/* Analytics Top Cards */}
            <div className="stats-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))' }}>
              <div className="stat-card">
                <div>
                  <div className="stat-label">Total Users</div>
                  <div className="stat-number" style={{ color: 'var(--text-main)' }}>{general_stats.total_users}</div>
                </div>
                <div className="stat-icon cyan">
                  <svg style={{ width: '24px', height: '24px', fill: 'none', stroke: 'currentColor', strokeWidth: 2 }} viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M15 19.128a9.38 9.38 0 002.625.372 9.337 9.337 0 004.121-.952 4.125 4.125 0 00-7.533-2.493M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128v.109A11.386 11.386 0 0110.089 20c-2.207 0-4.275-.626-6.022-1.71L4 18.5a4.5 4.5 0 017.377-3.473c.49.91.776 1.956.776 3.07v.003c0-.036.002-.072.006-.109zm0-10.5a3 3 0 11-6 0 3 3 0 016 0zm6 3a2.25 2.25 0 11-4.5 0 2.25 2.25 0 014.5 0zM5.25 12a2.25 2.25 0 11-4.5 0 2.25 2.25 0 014.5 0z" />
                  </svg>
                </div>
              </div>
              
              <div className="stat-card">
                <div>
                  <div className="stat-label">Total Drivers</div>
                  <div className="stat-number" style={{ color: 'var(--text-main)' }}>{general_stats.total_drivers}</div>
                </div>
                <div className="stat-icon gold">
                  <svg style={{ width: '24px', height: '24px', fill: 'none', stroke: 'currentColor', strokeWidth: 2 }} viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 18.75a1.5 1.5 0 01-3 0m3 0a1.5 1.5 0 00-3 0m3 0h6m-9 0H3.375a1.125 1.125 0 01-1.125-1.125V14.25m17.25 4.5a1.5 1.5 0 01-3 0m3 0a1.5 1.5 0 00-3 0m3 0h1.125c.621 0 1.129-.504 1.09-1.124l-.847-13.485c-.072-1.14-1.017-2.006-2.167-2.006H13.5m.75 12h-3m3 0a1.5 1.5 0 01-3 0m3 0a1.5 1.5 0 00-3 0m-9.75 0h9.75" />
                  </svg>
                </div>
              </div>

              <div className="stat-card">
                <div>
                  <div className="stat-label">Total Waste Requests</div>
                  <div className="stat-number" style={{ color: 'var(--primary)' }}>{general_stats.total_requests}</div>
                </div>
                <div className="stat-icon" style={{ backgroundColor: 'rgba(43, 130, 78, 0.08)', color: 'var(--primary)' }}>
                  <svg style={{ width: '24px', height: '24px', fill: 'none', stroke: 'currentColor', strokeWidth: 2 }} viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0l3.181 3.183a8.25 8.25 0 0013.803-3.7M4.031 9.865a8.25 8.25 0 0113.803-3.7l3.181 3.182m0-4.991v4.99" />
                  </svg>
                </div>
              </div>

              <div className="stat-card">
                <div>
                  <div className="stat-label">Total Revenue</div>
                  <div className="stat-number text-gradient" style={{ fontWeight: '800' }}>₹ {financial_stats.total_revenue}</div>
                </div>
                <div className="stat-icon" style={{ backgroundColor: 'rgba(15, 118, 110, 0.1)', color: 'var(--secondary)' }}>
                  <svg style={{ width: '24px', height: '24px', fill: 'none', stroke: 'currentColor', strokeWidth: 2 }} viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 8.25h19.5M2.25 9h19.5m-16.5 5.25h6m-6 2.25h3m-3.75 3h15a2.25 2.25 0 002.25-2.25V6.75A2.25 2.25 0 0019.5 4.5h-15a2.25 2.25 0 00-2.25 2.25v10.5A2.25 2.25 0 004.5 19.5z" />
                  </svg>
                </div>
              </div>
            </div>

            {/* Graphical Section */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(350px, 1fr))', gap: '2rem' }}>
              
              <div className="glass-panel" style={{ minHeight: '380px', display: 'flex', flexDirection: 'column', justifySelf: 'stretch' }}>
                <h3 style={{ fontSize: '1.15rem', marginBottom: '1.5rem', fontWeight: '700' }}>Waste Materials Distribution</h3>
                <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <div style={{ maxHeight: '260px', width: '100%', maxWidth: '260px' }}>
                    <Doughnut 
                      data={wasteChartData} 
                      options={{
                        responsive: true,
                        plugins: {
                          legend: {
                            position: 'bottom',
                            labels: { color: '#64748b', font: { family: 'Outfit', size: 11 } }
                          }
                        }
                      }} 
                    />
                  </div>
                </div>
              </div>

              <div className="glass-panel" style={{ minHeight: '380px' }}>
                <h3 style={{ fontSize: '1.15rem', marginBottom: '1.5rem', fontWeight: '700' }}>Daily Waste Requests</h3>
                <div style={{ height: '260px' }}>
                  <Line data={trendChartData} options={chartOptions} />
                </div>
              </div>

              <div className="glass-panel" style={{ minHeight: '380px' }}>
                <h3 style={{ fontSize: '1.15rem', marginBottom: '1.5rem', fontWeight: '700' }}>Collection Status Breakdown</h3>
                <div style={{ height: '260px' }}>
                  <Bar 
                    data={statusChartData} 
                    options={{
                      ...chartOptions,
                      plugins: {
                        ...chartOptions.plugins,
                        legend: { display: false }
                      }
                    }} 
                  />
                </div>
              </div>
            </div>

            {/* Data Grid: Recent requests */}
            <div className="glass-panel" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <h3 style={{ fontSize: '1.25rem', fontWeight: '700' }}>Recent Waste Requests</h3>
              
              {recent_requests.length === 0 ? (
                <p style={{ color: 'var(--text-muted)' }}>No garbage request records found.</p>
              ) : (
                <div className="table-wrapper">
                  <table className="premium-table">
                    <thead>
                      <tr>
                        <th>ID</th>
                        <th>User ID</th>
                        <th>Waste Type</th>
                        <th>Suggested Disposal</th>
                        <th>Pickup Address</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {recent_requests.map((req) => (
                        <tr key={req.id}>
                          <td><strong style={{ color: 'var(--secondary)', fontFamily: 'monospace' }}>#{req.id}</strong></td>
                          <td><span style={{ color: 'var(--text-muted)' }}>User #{req.user}</span></td>
                          <td><span style={{ fontWeight: '600', textTransform: 'capitalize' }}>{req.waste_type}</span></td>
                          <td><span style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>{req.disposal_method}</span></td>
                          <td>
                            <span style={{ fontSize: '0.9rem', maxWidth: '240px', display: 'inline-block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={req.location}>
                              {req.location}
                            </span>
                          </td>
                          <td>{getStatusBadge(req.status)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        )}

        {/* TAB 2: Pending Driver Requests */}
        {activeTab === 'requests' && (
          <div className="glass-panel" style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
            <div style={{ borderBottom: '1px solid rgba(0,0,0,0.06)', paddingBottom: '1rem' }}>
              <h3 style={{ fontSize: '1.25rem', fontWeight: '700' }}>Pending Driver Verification Requests</h3>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', marginTop: '0.25rem' }}>Review the uploaded driver license and vehicle details before approving driver system access.</p>
            </div>

            {driversLoading ? (
              <p style={{ color: 'var(--text-muted)' }}>Loading drivers data...</p>
            ) : drivers.filter(d => !d.approved).length === 0 ? (
              <div style={{ textAlign: 'center', padding: '3rem 2rem', color: 'var(--text-muted)' }}>
                <svg style={{ width: '48px', height: '48px', stroke: 'var(--primary)', strokeWidth: '1.5', fill: 'none', margin: '0 auto 1rem' }} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12c0 1.268-.63 2.39-1.593 3.068a3.745 3.745 0 01-1.043 3.296 3.745 3.745 0 01-3.296 1.043A3.745 3.745 0 0112 21c-1.268 0-2.39-.63-3.068-1.593a3.746 3.746 0 01-3.296-1.043 3.745 3.745 0 01-1.043-3.296A3.745 3.745 0 013 12c0-1.268.63-2.39 1.593-3.068a3.745 3.745 0 011.043-3.296 3.746 3.746 0 013.296-1.043A3.746 3.746 0 0112 3c1.268 0 2.39.63 3.068 1.593a3.746 3.746 0 013.296 1.043 3.746 3.746 0 011.043 3.296A3.75 3.75 0 0121 12z" />
                </svg>
                <h4 style={{ fontWeight: '700', color: 'var(--text-main)' }}>All Driver Accounts Verified</h4>
                <p style={{ fontSize: '0.85rem', marginTop: '0.25rem' }}>There are currently no new driver registrations waiting for admin approval.</p>
              </div>
            ) : (
              <div className="table-wrapper">
                <table className="premium-table">
                  <thead>
                    <tr>
                      <th>Driver Name</th>
                      <th>Joined Date</th>
                      <th>Vehicle Number</th>
                      <th>Email</th>
                      <th>Phone</th>
                      <th>License Image</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {drivers.filter(d => !d.approved).map((driver) => (
                      <tr key={driver.id}>
                        <td><strong style={{ color: 'var(--text-main)' }}>{driver.username}</strong></td>
                        <td><span style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>{driver.date_joined}</span></td>
                        <td><span className="badge badge-pending" style={{ fontFamily: 'monospace', fontWeight: '700', fontSize: '0.85rem' }}>{driver.vehicle_number || 'N/A'}</span></td>
                        <td><span style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>{driver.email}</span></td>
                        <td><span style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>{driver.phone || 'N/A'}</span></td>
                        <td>
                          {driver.license_image ? (
                            <a 
                              href={`http://127.0.0.1:8000${driver.license_image}`} 
                              target="_blank" 
                              rel="noopener noreferrer"
                              title="Click to view full license image"
                            >
                              <img 
                                src={`http://127.0.0.1:8000${driver.license_image}`} 
                                alt="Driver License" 
                                style={{ width: '90px', height: '55px', borderRadius: '4px', objectFit: 'cover', border: '1px solid var(--border-light)', boxShadow: '0 2px 5px rgba(0,0,0,0.08)', cursor: 'zoom-in' }} 
                              />
                            </a>
                          ) : (
                            <span style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>No Image Uploaded</span>
                          )}
                        </td>
                        <td>
                          <div style={{ display: 'flex', gap: '0.5rem' }}>
                            <button
                              onClick={() => handleApproveDriver(driver.id)}
                              className="badge badge-accepted"
                              style={{ border: 'none', cursor: 'pointer', padding: '0.5rem 1rem', fontWeight: '700', fontSize: '0.8rem', display: 'inline-block' }}
                              disabled={actionLoading}
                            >
                              Approve
                            </button>
                            <button
                              onClick={() => handleRejectDriver(driver.id)}
                              className="badge badge-pending"
                              style={{ border: 'none', cursor: 'pointer', padding: '0.5rem 1rem', fontWeight: '700', fontSize: '0.8rem', backgroundColor: 'rgba(239, 68, 68, 0.1)', color: '#ef4444', display: 'inline-block' }}
                              disabled={actionLoading}
                            >
                              Reject
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: Active Drivers Grid */}
        {activeTab === 'drivers' && (
          <div className="glass-panel" style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
            <div style={{ borderBottom: '1px solid rgba(0,0,0,0.06)', paddingBottom: '1rem' }}>
              <h3 style={{ fontSize: '1.25rem', fontWeight: '700' }}>Active System Drivers</h3>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', marginTop: '0.25rem' }}>View, track, and manage all active collection drivers registered in the circular network.</p>
            </div>

            {driversLoading ? (
              <p style={{ color: 'var(--text-muted)' }}>Loading drivers data...</p>
            ) : drivers.filter(d => d.approved).length === 0 ? (
              <div style={{ textAlign: 'center', padding: '3rem 2rem', color: 'var(--text-muted)' }}>
                <p style={{ fontSize: '1.05rem', fontWeight: '600' }}>No Approved Drivers Found</p>
                <p style={{ fontSize: '0.85rem', marginTop: '0.25rem' }}>Approved driver registration requests will display in this grid.</p>
              </div>
            ) : (
              <div className="table-wrapper">
                <table className="premium-table">
                  <thead>
                    <tr>
                      <th>Driver Name</th>
                      <th>Joined Date</th>
                      <th>Vehicle Number</th>
                      <th>Email</th>
                      <th>Phone</th>
                      <th>License Image</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {drivers.filter(d => d.approved).map((driver) => (
                      <tr key={driver.id}>
                        <td><strong style={{ color: 'var(--text-main)' }}>{driver.username}</strong></td>
                        <td><span style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>{driver.date_joined}</span></td>
                        <td><span className="badge badge-accepted" style={{ fontFamily: 'monospace', fontWeight: '700', fontSize: '0.85rem', backgroundColor: 'rgba(15, 118, 110, 0.08)', color: 'var(--secondary)' }}>{driver.vehicle_number || 'N/A'}</span></td>
                        <td><span style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>{driver.email}</span></td>
                        <td><span style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>{driver.phone || 'N/A'}</span></td>
                        <td>
                          {driver.license_image ? (
                            <a 
                              href={`http://127.0.0.1:8000${driver.license_image}`} 
                              target="_blank" 
                              rel="noopener noreferrer"
                              title="Click to view full license image"
                            >
                              <img 
                                src={`http://127.0.0.1:8000${driver.license_image}`} 
                                alt="Driver License" 
                                style={{ width: '90px', height: '55px', borderRadius: '4px', objectFit: 'cover', border: '1px solid var(--border-light)', boxShadow: '0 2px 5px rgba(0,0,0,0.08)', opacity: 0.8 }} 
                              />
                            </a>
                          ) : (
                            <span style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>No Image</span>
                          )}
                        </td>
                        <td>
                          <button
                            onClick={() => handleRejectDriver(driver.id)}
                            className="badge badge-pending"
                            style={{ border: 'none', cursor: 'pointer', padding: '0.5rem 1rem', fontWeight: '700', fontSize: '0.8rem', backgroundColor: 'rgba(239, 68, 68, 0.1)', color: '#ef4444', display: 'inline-block' }}
                            disabled={actionLoading}
                          >
                            Remove Driver
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

      </div>
    </div>
  );
};

export default AdminDashboard;
