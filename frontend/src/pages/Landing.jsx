import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import api from '../api';
import cityCleanupImg from '../assets/city_cleanup.png';

const Landing = () => {
  const { user, loading } = useAuth();
  
  // Custom carbon savings state for interactive slider
  const [wasteVolume, setWasteVolume] = useState(15);
  const [requests, setRequests] = useState([]);
  const [loadingStats, setLoadingStats] = useState(false);

  // Deterministic weight per request based on waste_type & id
  const getRequestWeight = (wasteType, id) => {
    const typeLower = (wasteType || 'trash').toLowerCase();
    let baseWeight = 1.0;
    if (typeLower.includes('glass')) baseWeight = 1.2;
    else if (typeLower.includes('plastic')) baseWeight = 0.4;
    else if (typeLower.includes('metal')) baseWeight = 1.8;
    else if (typeLower.includes('paper')) baseWeight = 0.3;
    else if (typeLower.includes('cardboard')) baseWeight = 0.7;
    else baseWeight = 0.9;
    
    // Add small variance based on ID
    const variance = ((id % 5) - 2) * 0.1;
    return Math.max(0.1, Number((baseWeight + variance).toFixed(2)));
  };

  useEffect(() => {
    if (user) {
      setLoadingStats(true);
      api.get('/requests/')
        .then(response => {
          setRequests(response.data);
        })
        .catch(err => {
          console.error('Failed to fetch request stats:', err);
        })
        .finally(() => {
          setLoadingStats(false);
        });
    }
  }, [user]);

  // Compute stats automatically if user is logged in
  let dynamicWeight = 0;
  if (user && requests.length > 0) {
    if (user.role === 'DRIVER') {
      // Driver gets points for accepted/completed requests assigned to them
      const assignedRequests = requests.filter(req => req.assigned_driver === user.id);
      dynamicWeight = assignedRequests.reduce((sum, req) => sum + getRequestWeight(req.waste_type, req.id), 0);
    } else {
      // User gets points for their requests
      dynamicWeight = requests.reduce((sum, req) => sum + getRequestWeight(req.waste_type, req.id), 0);
    }
  }

  const calculateImpact = (kg) => {
    return {
      co2: (kg * 0.95).toFixed(1),
      water: (kg * 4.2).toFixed(1),
      points: Math.round(kg * 100) // 1kg waste = 100 eco points!
    };
  };

  const stats = loading ? { co2: '-', water: '-', points: '-' } : user ? calculateImpact(dynamicWeight) : calculateImpact(wasteVolume);

  return (
    <div className="bg-gradient-premium" style={{ minHeight: 'calc(100vh - 70px)', padding: '0' }}>
      <div style={{ maxWidth: '1200px', margin: '0 auto', padding: '4rem 2rem', display: 'flex', flexDirection: 'column', gap: '8rem' }}>
        
        {/* SmartWaste Premium Hero Section */}
        <section style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', padding: '6rem 0 4rem', maxWidth: '900px', margin: '0 auto' }}>
          <span className="badge badge-accepted" style={{ fontSize: '0.85rem', padding: '0.5rem 1.25rem', marginBottom: '1.5rem' }}>
            RECYCLING AND CIRCULARITY PLATFORM
          </span>
          <h1 style={{ fontSize: '3.75rem', fontWeight: '800', lineHeight: '1.15', color: 'var(--text-main)', letterSpacing: '-1.5px', marginBottom: '1.5rem' }}>
            Building sustainable, inclusive, and economic waste management and recycling systems
          </h1>
          <p style={{ color: 'var(--text-muted)', fontSize: '1.25rem', lineHeight: '1.65', fontWeight: '400', maxWidth: '780px', marginBottom: '2.5rem' }}>
            We partner with governments, communities, and private companies to bridge global ambitions with local action, making material systems and behaviors more circular.
          </p>
          
          <div style={{ display: 'flex', gap: '1rem', justifyContent: 'center' }}>
            {user ? (
              user.role === 'USER' ? (
                <Link to="/upload" className="nav-btn" style={{ fontSize: '1.05rem', padding: '0.9rem 2.25rem' }}>
                  Access Material Scanner
                </Link>
              ) : user.role === 'DRIVER' ? (
                <Link to="/driver" className="nav-btn" style={{ fontSize: '1.05rem', padding: '0.9rem 2.25rem' }}>
                  Open Driver Dashboard
                </Link>
              ) : (
                <Link to="/admin" className="nav-btn" style={{ fontSize: '1.05rem', padding: '0.9rem 2.25rem' }}>
                  Open Admin Dashboard
                </Link>
              )
            ) : (
              <>
                <Link to="/register" className="nav-btn" style={{ fontSize: '1.05rem', padding: '0.9rem 2.25rem' }}>
                  Join the Initiative
                </Link>
                <Link to="/login" className="nav-btn-secondary" style={{ fontSize: '1.05rem', padding: '0.9rem 2.25rem' }}>
                  Sign In
                </Link>
              </>
            )}
          </div>
        </section>
 
        {/* SmartWaste Scrolled Down Section */}
        <section style={{ display: 'grid', gridTemplateColumns: '0.9fr 1.1fr', gap: '4rem', alignItems: 'center', padding: '2rem 0' }}>
          {/* Animated illustration container */}
          <div style={{ position: 'relative', display: 'flex', justifyContent: 'center' }}>
            <div style={{ position: 'absolute', top: '-10px', left: '-10px', right: '10px', bottom: '10px', border: '2px solid rgba(43,130,78,0.06)', borderRadius: 'var(--radius-lg)', zIndex: 0 }}></div>
            <img
              src={cityCleanupImg}
              alt="SmartWaste community cleanup"
              style={{
                width: '100%',
                maxWidth: '480px',
                borderRadius: 'var(--radius-lg)',
                boxShadow: '0 20px 40px rgba(0,0,0,0.06)',
                zIndex: 1,
                border: '1px solid var(--border-light)',
                animation: 'pulseGlow 4s ease-in-out infinite'
              }}
            />
            <style>{`
              @keyframes pulseGlow {
                0% { transform: translateY(0px); }
                50% { transform: translateY(-8px); }
                100% { transform: translateY(0px); }
              }
            `}</style>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem', textAlign: 'left' }}>
            <span className="badge badge-accepted" style={{ alignSelf: 'flex-start', fontSize: '0.85rem' }}>
              OUR METHOD
            </span>
            <h2 style={{ fontSize: '2.5rem', fontWeight: '800', lineHeight: '1.15', color: 'var(--text-main)', letterSpacing: '-1px' }}>
              Real Change, At Scale
            </h2>
            <p style={{ color: 'var(--text-muted)', fontSize: '1.1rem', lineHeight: '1.7' }}>
              SmartWaste works across the waste value chain to reduce waste and return materials to productive use. We partner with cities to build high-performing waste management and recycling systems, and with industry to build the markets, demand and capacity that make those systems productive and transparent.
            </p>
            <div style={{ borderLeft: '3px solid var(--primary)', paddingLeft: '1.5rem', margin: '1rem 0' }}>
              <p style={{ fontStyle: 'italic', color: 'var(--text-main)', fontWeight: '500' }}>
                "Circularity requires structural shifts. Together, we connect technology and community behaviors to ensure material streams never end up in nature."
              </p>
            </div>
          </div>
        </section>

        {/* Features/Highlights grid */}
        <section>
          <div style={{ textAlign: 'center', marginBottom: '4rem' }}>
            <span className="badge badge-accepted" style={{ marginBottom: '1rem' }}>SYSTEM CAPABILITIES</span>
            <h2 style={{ fontSize: '2rem', fontWeight: '800' }}>Platform Workflows</h2>
            <p style={{ color: 'var(--text-muted)' }}>Connecting citizens, collectors, and cities dynamically.</p>
          </div>
          
          <div className="grid-2">
            <div className="glass-panel interactive">
              <h3 style={{ fontSize: '1.25rem', marginBottom: '0.5rem', fontWeight: '700' }}>Instant Material Classification</h3>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.95rem', lineHeight: '1.6' }}>
                Upload photos of curbside waste. Our system classifies the items into cardboard, glass, metal, paper, and plastic immediately.
              </p>
            </div>
            
            <div className="glass-panel interactive">
              <h3 style={{ fontSize: '1.25rem', marginBottom: '0.5rem', fontWeight: '700' }}>Diverting to Recycling Streams</h3>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.95rem', lineHeight: '1.6' }}>
                Receive precise classification results alongside custom recycling guidelines to correctly separate high-value materials.
              </p>
            </div>
            
            <div className="glass-panel interactive">
              <h3 style={{ fontSize: '1.25rem', marginBottom: '0.5rem', fontWeight: '700' }}>Guaranteed Curbside Collection</h3>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.95rem', lineHeight: '1.6' }}>
                Submit secure collection requests with custom address coordinates and fund processing fees through simulated checkout.
              </p>
            </div>
            
            <div className="glass-panel interactive">
              <h3 style={{ fontSize: '1.25rem', marginBottom: '0.5rem', fontWeight: '700' }}>Community Economic Benefits</h3>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.95rem', lineHeight: '1.6' }}>
                Enable local collection drivers to claim routes, receive 25% payouts for completed collections, and transparently track earnings.
              </p>
            </div>
          </div>
        </section>
 
        {/* SmartWaste Metrics Footer banner */}
        <section className="glass-panel" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', textAlign: 'center', padding: '3rem 2rem', background: 'linear-gradient(135deg, rgba(43,130,78,0.03) 0%, rgba(15,118,110,0.03) 100%)', border: '1px solid var(--border-light)' }}>
          <div>
            <div className="text-gradient" style={{ fontSize: '2.5rem', fontWeight: '800' }}>Sustainable</div>
            <div style={{ color: 'var(--text-muted)', fontSize: '0.85rem', textTransform: 'uppercase', fontWeight: '600', marginTop: '0.25rem', letterSpacing: '0.5px' }}>Material Circularity</div>
          </div>
          <div style={{ borderLeft: '1px solid var(--border-light)', borderRight: '1px solid var(--border-light)' }}>
            <div className="text-gradient" style={{ fontSize: '2.5rem', fontWeight: '800' }}>Inclusive</div>
            <div style={{ color: 'var(--text-muted)', fontSize: '0.85rem', textTransform: 'uppercase', fontWeight: '600', marginTop: '0.25rem', letterSpacing: '0.5px' }}>Community Workforces</div>
          </div>
          <div>
            <div className="text-gradient" style={{ fontSize: '2.5rem', fontWeight: '800' }}>Economic</div>
            <div style={{ color: 'var(--text-muted)', fontSize: '0.85rem', textTransform: 'uppercase', fontWeight: '600', marginTop: '0.25rem', letterSpacing: '0.5px' }}>Sustained Drivers</div>
          </div>
        </section>

      </div>

      {/* Partner with Us Section */}
      <section className="partner-container">
        <h2 style={{ fontSize: '3rem', fontWeight: '800', marginBottom: '1.25rem', letterSpacing: '-1.5px', color: '#ffffff' }}>
          Partner with Us
        </h2>
        <p style={{ fontSize: '1.25rem', opacity: '0.9', marginBottom: '2.5rem', maxWidth: '650px', fontWeight: '400', lineHeight: '1.5', color: '#ffffff' }}>
          Help us shape the future of circular waste management
        </p>
        
        {user ? (
          user.role === 'USER' ? (
            <Link to="/upload" className="partner-btn">
              Join Us
            </Link>
          ) : user.role === 'DRIVER' ? (
            <Link to="/driver" className="partner-btn">
              Join Us
            </Link>
          ) : (
            <Link to="/admin" className="partner-btn">
              Join Us
            </Link>
          )
        ) : (
          <Link to="/register" className="partner-btn">
            Join Us
          </Link>
        )}
      </section>

      {/* Purple Landing Footer Bar */}
      <footer className="landing-footer">
        <div className="landing-footer-container">
          <div>
            Copyright © 2026 SmartWaste. All rights reserved.
          </div>
          <div>
            SmartWaste is a 501(c)(3) public charity.
          </div>
          <div>
            <a href="#" style={{ color: 'white', opacity: 0.85, textDecoration: 'none', transition: 'opacity 0.2s' }} onMouseOver={(e) => e.target.style.opacity = '1'} onMouseOut={(e) => e.target.style.opacity = '0.85'}>
              Privacy Policy
            </a>
          </div>
          <div className="landing-footer-socials">
            {/* LinkedIn Link */}
            <a 
              href="https://www.linkedin.com/in/siva-lakshmi-4b28b3320/" 
              target="_blank" 
              rel="noopener noreferrer" 
              title="LinkedIn Profile"
            >
              <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor">
                <path d="M19 0h-14c-2.761 0-5 2.239-5 5v14c0 2.761 2.239 5 5 5h14c2.762 0 5-2.239 5-5v-14c0-2.761-2.238-5-5-5zm-11 19h-3v-11h3v11zm-1.5-12.268c-.966 0-1.75-.779-1.75-1.75s.784-1.75 1.75-1.75 1.75.779 1.75 1.75-.784 1.75-1.75 1.75zm13.5 12.268h-3v-5.604c0-3.368-4-3.113-4 0v5.604h-3v-11h3v1.765c1.396-2.586 7-2.777 7 2.476v6.759z"/>
              </svg>
            </a>
            {/* Email Link */}
            <a 
              href="mailto:sivalakshmips37@gmail.com" 
              title="Send Email"
            >
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/>
                <polyline points="22,6 12,13 2,6"/>
              </svg>
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default Landing;
