import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api';
import upiImg from '../assets/upi.jpeg';
import { useAuth } from '../context/AuthContext';

const UserDashboard = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  // Steps: 'scanner' -> 'checkout' -> 'confirmed'
  const [step, setStep] = useState('scanner');
  
  // List of uploaded/scanned items
  const [scannedItems, setScannedItems] = useState([]);
  const [location, setLocation] = useState('');
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  
  // Payment States
  const [razorpayOrderId, setRazorpayOrderId] = useState('');
  const [razorpayAmount, setRazorpayAmount] = useState(150);
  const [dbPaymentIds, setDbPaymentIds] = useState([]);
  const [isMockFallback, setIsMockFallback] = useState(false);

  // Custom Payment Tab States
  const [paymentTab, setPaymentTab] = useState('cards');
  const [cardNumber, setCardNumber] = useState('');
  const [cardName, setCardName] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvv, setCardCvv] = useState('');
  const [isFlipped, setIsFlipped] = useState(false);
  const [selectedBank, setSelectedBank] = useState('');
  const [upiId, setUpiId] = useState('');
  const [timeLeft, setTimeLeft] = useState(180); // 3 minutes for UPI QR
  const [historyRequests, setHistoryRequests] = useState([]);
  const [sharingRequestId, setSharingRequestId] = useState(null);
  const [dismissedCollections, setDismissedCollections] = useState([]);

  useEffect(() => {
    fetchHistory();
    
    // Load Razorpay Standard Checkout SDK dynamically
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    document.body.appendChild(script);

    // Silent polling for request status updates every 5 seconds
    const interval = setInterval(() => {
      fetchHistorySilent();
    }, 5000);

    return () => {
      clearInterval(interval);
      if (document.body.contains(script)) {
        document.body.removeChild(script);
      }
    };
  }, []);

  const fetchHistory = async () => {
    try {
      const response = await api.get('/requests/');
      setHistoryRequests(response.data);
    } catch (err) {
      console.error('Failed to load request history for eco stats', err);
    }
  };

  const fetchHistorySilent = async () => {
    try {
      const response = await api.get('/requests/');
      setHistoryRequests(response.data);
    } catch (err) {
      console.error('Silent request stats refresh failed', err);
    }
  };

  useEffect(() => {
    let timer;
    if (step === 'checkout' && paymentTab === 'upi' && timeLeft > 0) {
      timer = setInterval(() => {
        setTimeLeft((prev) => prev - 1);
      }, 1000);
    }
    return () => clearInterval(timer);
  }, [step, paymentTab, timeLeft]);

  const formatTime = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  };

  // Trigger YOLO detection on a newly uploaded file
  const detectWasteItem = async (itemId, file) => {
    const formData = new FormData();
    formData.append('image', file);

    try {
      // Small delay for the laser scan visual effect
      await new Promise(resolve => setTimeout(resolve, 2200));

      const response = await api.post('/detect-waste/', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });

      setScannedItems(prev => prev.map(item => {
        if (item.id === itemId) {
          return {
            ...item,
            status: 'success',
            detectedType: response.data.waste_type,
            disposalMethod: response.data.disposal_method,
            imageUrl: response.data.image_url
          };
        }
        return item;
      }));
    } catch (err) {
      console.error(err);
      setScannedItems(prev => prev.map(item => {
        if (item.id === itemId) {
          return {
            ...item,
            status: 'failed',
            error: err.response?.data?.error || 'AI Inference failed.'
          };
        }
        return item;
      }));
    }
  };

  const handleFilesAdded = (filesList) => {
    setError(null);
    const validFiles = Array.from(filesList).filter(file => file.type.startsWith('image/'));

    if (validFiles.length === 0) {
      setError('Please upload valid waste images (JPEG, PNG).');
      return;
    }

    validFiles.forEach(file => {
      const itemId = Math.random().toString(36).substring(2, 11);
      const newItem = {
        id: itemId,
        file: file,
        preview: URL.createObjectURL(file),
        status: 'scanning',
        detectedType: '',
        disposalMethod: '',
        imageUrl: ''
      };

      setScannedItems(prev => [...prev, newItem]);
      detectWasteItem(itemId, file);
    });
  };

  const handleDragOver = (e) => {
    e.preventDefault();
  };

  const handleDrop = (e) => {
    e.preventDefault();
    if (e.dataTransfer.files) {
      handleFilesAdded(e.dataTransfer.files);
    }
  };

  const deleteScannedItem = (id) => {
    setScannedItems(prev => prev.filter(item => item.id !== id));
  };

  // Submit all items concurrently and proceed to checkout
  const handleBatchSubmit = async (e) => {
    e.preventDefault();
    const successfulScans = scannedItems.filter(item => item.status === 'success');

    if (successfulScans.length === 0) {
      setError('You must have at least one successfully scanned item to schedule a pickup.');
      return;
    }

    if (!location || !location.trim()) {
      setError('Please enter your pickup location address. A valid address is strictly required to proceed to the payment gateway.');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      // Step 1: Submit all waste requests in parallel
      const requestPromises = successfulScans.map(item => {
        const formData = new FormData();
        formData.append('location', location);
        formData.append('image_path', item.file);
        formData.append('waste_type', item.detectedType);
        formData.append('disposal_method', item.disposalMethod);
        return api.post('/requests/', formData, {
          headers: { 'Content-Type': 'multipart/form-data' }
        });
      });

      const responses = await Promise.all(requestPromises);
      const createdRequests = responses.map(res => res.data);

      // Step 2: Create a payment order associated with the first request in the batch
      const firstRequest = createdRequests[0];
      const orderResponse = await api.post('/payment/create-order/', {
        request_id: firstRequest.id
      });

      // Link payment references
      setRazorpayOrderId(orderResponse.data.razorpay_order_id);
      setRazorpayAmount(orderResponse.data.razorpay_amount);
      setIsMockFallback(orderResponse.data.is_mock_fallback || false);
      
      // Save all payment database references so we can update them on success
      setDbPaymentIds([orderResponse.data.payment_id]);

      setStep('checkout');
    } catch (err) {
      console.error(err);
      setError(err.response?.data?.error || 'Failed to register waste requests batch.');
    } finally {
      setLoading(false);
    }
  };

  const simulatePaymentSuccess = async () => {
    setError(null);
    setLoading(true);
    try {
      // Process payment verification for each database payment record
      await Promise.all(dbPaymentIds.map(dbPayId => {
        return api.post('/payment/verify/', {
          razorpay_payment_id: 'pay_mock_' + Math.random().toString(36).substring(2, 10),
          razorpay_order_id: razorpayOrderId || 'mock_order_id',
          razorpay_signature: 'mock_signature',
          db_payment_id: dbPayId
        });
      }));
      setStep('confirmed');
    } catch (verifErr) {
      console.error(verifErr);
      setError('Payment authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleRazorpayPayment = () => {
    setError(null);
    if (!window.Razorpay) {
      setError("Razorpay checkout SDK failed to load. Please verify your internet connection.");
      return;
    }

    const options = {
      key: "rzp_test_Sohfe9eauoIfo8", // Real Razorpay API Key ID
      amount: razorpayAmount * 100, // Amount in paisa
      currency: "INR",
      name: "WasteAI",
      description: "Curbside waste collection processing fee",
      order_id: razorpayOrderId,
      handler: async function (response) {
        setLoading(true);
        try {
          // Process payment verification for each database payment record
          await Promise.all(dbPaymentIds.map(dbPayId => {
            return api.post('/payment/verify/', {
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_order_id: response.razorpay_order_id,
              razorpay_signature: response.razorpay_signature,
              db_payment_id: dbPayId
            });
          }));
          setStep('confirmed');
        } catch (verifErr) {
          console.error(verifErr);
          setError(verifErr.response?.data?.error || 'Payment signature verification failed.');
        } finally {
          setLoading(false);
        }
      },
      prefill: {
        name: user ? user.username : "devi",
        email: user && user.email ? user.email : "customer@example.com",
        contact: user && user.phone ? user.phone : "9999999999"
      },
      notes: {
        address: location
      },
      theme: {
        color: "#2b824e" // Matches our brand green!
      }
    };

    const rzp = new window.Razorpay(options);
    rzp.on('payment.failed', function (response) {
      setError(response.error.description || 'Payment transaction failed.');
    });
    rzp.open();
  };

  const handleGetCurrentLocation = () => {
    if (navigator.geolocation) {
      setLocation("Retrieving coordinates...");
      navigator.geolocation.getCurrentPosition(async (position) => {
        const { latitude, longitude } = position.coords;
        setLocation("Converting to street address...");
        try {
          const response = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}`);
          const data = await response.json();
          if (data && data.display_name) {
            setLocation(data.display_name);
          } else {
            setLocation(`Latitude: ${latitude.toFixed(6)}, Longitude: ${longitude.toFixed(6)}`);
          }
        } catch (err) {
          console.error("Reverse geocoding failed", err);
          setLocation(`Latitude: ${latitude.toFixed(6)}, Longitude: ${longitude.toFixed(6)}`);
        }
      }, (error) => {
        console.error(error);
        alert("Failed to retrieve current location. Please verify GPS permissions.");
        setLocation("");
      });
    } else {
      alert("Geolocation is not supported by your browser.");
    }
  };

  const resetFlow = () => {
    setScannedItems([]);
    setStep('scanner');
    setLocation('');
    setError(null);
    fetchHistory();
    // Reset payment fields
    setCardNumber('');
    setCardName('');
    setCardExpiry('');
    setCardCvv('');
    setIsFlipped(false);
    setSelectedBank('');
    setUpiId('');
    setTimeLeft(180);
    setIsMockFallback(false);
  };

  const handleCardNumberChange = (e) => {
    const val = e.target.value.replace(/\D/g, '');
    const matches = val.match(/\d{4,16}/g);
    const match = (matches && matches[0]) || '';
    const parts = [];

    for (let i = 0, len = match.length; i < len; i += 4) {
      parts.push(match.substring(i, i + 4));
    }

    if (parts.length > 0) {
      setCardNumber(parts.join(' '));
    } else {
      setCardNumber(val.substring(0, 19));
    }
  };

  const handleExpiryChange = (e) => {
    const val = e.target.value.replace(/\D/g, '');
    if (val.length >= 2) {
      setCardExpiry(val.substring(0, 2) + '/' + val.substring(2, 4));
    } else {
      setCardExpiry(val);
    }
  };

  return (
    <div className="bg-gradient-premium" style={{ minHeight: 'calc(100vh - 70px)', padding: '3rem 2rem' }}>
      
      <style>{`
        .payment-modal-container {
          perspective: 1000px;
          margin-bottom: 2rem;
        }
        .card-inner {
          width: 100%;
          height: 200px;
          transition: transform 0.6s;
          transform-style: preserve-3d;
          position: relative;
        }
        .card-inner.flipped {
          transform: rotateY(180deg);
        }
        .card-front, .card-back {
          backface-visibility: hidden;
          position: absolute;
          top: 0;
          left: 0;
          width: 100%;
          height: 100%;
          border-radius: var(--radius-md);
          color: white;
          box-shadow: 0 15px 30px rgba(43, 130, 78, 0.15);
        }
        .card-front {
          background: linear-gradient(135deg, var(--primary) 0%, #1e5c36 100%);
          padding: 1.5rem;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          z-index: 2;
          transform: rotateY(0deg);
        }
        .card-back {
          background: linear-gradient(135deg, #1e293b 0%, #0f172a 100%);
          transform: rotateY(180deg);
          padding: 1.5rem 0;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
        }
        .card-chip {
          width: 45px;
          height: 35px;
          background: linear-gradient(135deg, #f59e0b 0%, #d97706 100%);
          border-radius: 6px;
        }
        .card-magnetic-stripe {
          background: #000;
          height: 40px;
          width: 100%;
          margin-top: 1rem;
        }
        .card-signature-area {
          background: #e2e8f0;
          height: 40px;
          width: 80%;
          margin-left: 1.5rem;
          display: flex;
          align-items: center;
          justify-content: flex-end;
          padding-right: 1rem;
          color: #0f172a;
          font-family: 'Courier New', Courier, monospace;
          font-weight: 700;
          border-radius: 4px;
        }
        .bank-grid-btn {
          background: #ffffff;
          border: 1px solid rgba(0, 0, 0, 0.08);
          border-radius: var(--radius-sm);
          padding: 1rem;
          font-weight: 600;
          cursor: pointer;
          transition: var(--transition);
          color: var(--text-main);
          text-align: center;
        }
        .bank-grid-btn.selected {
          border-color: var(--primary);
          background: rgba(43, 130, 78, 0.06);
          color: var(--primary);
        }
        .bank-grid-btn:hover {
          border-color: var(--primary);
          background: rgba(43, 130, 78, 0.02);
        }
        
        /* Grid scanner visual cards styling */
        .scan-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
          gap: 1.5rem;
          width: 100%;
          margin-bottom: 2rem;
        }
        .scan-card {
          border-radius: var(--radius-md);
          background: rgba(255, 255, 255, 0.65);
          backdrop-filter: blur(10px);
          border: 1px solid var(--border-light);
          padding: 1rem;
          display: flex;
          flex-direction: column;
          gap: 0.75rem;
          position: relative;
          overflow: hidden;
          box-shadow: 0 4px 12px rgba(0, 0, 0, 0.03);
          transition: transform 0.2s ease, box-shadow 0.2s ease;
        }
        .scan-card:hover {
          transform: translateY(-2px);
          box-shadow: 0 8px 20px rgba(0, 0, 0, 0.06);
        }
        .scan-card-thumb {
          width: 100%;
          height: 140px;
          border-radius: var(--radius-sm);
          object-fit: cover;
          border: 1px solid var(--border-light);
        }
        .scan-delete-btn {
          position: absolute;
          top: 0.5rem;
          right: 0.5rem;
          background: rgba(239, 68, 68, 0.9);
          color: white;
          border: none;
          width: 24px;
          height: 24px;
          border-radius: 50%;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          font-weight: bold;
          font-size: 0.75rem;
          transition: background 0.2s;
          z-index: 10;
        }
        .scan-delete-btn:hover {
          background: rgb(220, 38, 38);
        }
        
        /* Scanning animation laser */
        .scan-laser-container {
          position: relative;
          width: 100%;
          height: 140px;
          overflow: hidden;
          border-radius: var(--radius-sm);
        }
        .scan-laser-line {
          position: absolute;
          width: 100%;
          height: 4px;
          background: rgba(34, 197, 94, 0.85);
          box-shadow: 0 0 12px #22c55e, 0 0 4px #22c55e;
          z-index: 5;
          animation: laserMove 2.2s linear infinite;
        }
        @keyframes laserMove {
          0% { top: 0%; }
          50% { top: 100%; }
          100% { top: 0%; }
        }
        .scan-scanning-overlay {
          position: absolute;
          top: 0;
          left: 0;
          right: 0;
          bottom: 0;
          background: rgba(0, 0, 0, 0.4);
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          color: white;
          font-size: 0.85rem;
          font-weight: 600;
          gap: 0.5rem;
          z-index: 4;
        }
      `}</style>

      <div style={{ maxWidth: '850px', margin: '0 auto' }}>
        
        {/* Step: Scanner Board */}
        {step === 'scanner' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
            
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
                  background: historyRequests.length < 3 ? 'rgba(52, 211, 153, 0.1)' : historyRequests.length < 8 ? 'rgba(59, 130, 246, 0.1)' : 'rgba(251, 191, 36, 0.1)', 
                  border: historyRequests.length < 3 ? '1px solid rgba(52, 211, 153, 0.3)' : historyRequests.length < 8 ? '1px solid rgba(59, 130, 246, 0.3)' : '1px solid rgba(251, 191, 36, 0.3)',
                  borderRadius: '30px', 
                  padding: '0.4rem 1.25rem', 
                  fontSize: '0.85rem', 
                  color: historyRequests.length < 3 ? '#34d399' : historyRequests.length < 8 ? '#60a5fa' : '#fbbf24',
                  fontWeight: '700',
                  letterSpacing: '0.5px'
                }}>
                  🏆 {historyRequests.length < 3 ? 'Eco Seedling' : historyRequests.length < 8 ? 'Forest Guardian' : 'Planet Champion'}
                </div>
              </div>

              {/* Stats Grid */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '1rem' }}>
                <div style={{ background: 'rgba(255, 255, 255, 0.02)', border: '1px solid var(--border-light)', borderRadius: '12px', padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                  <span style={{ fontSize: '0.75rem', textTransform: 'uppercase', color: 'var(--text-muted)', fontWeight: '600', letterSpacing: '0.5px' }}>Total Pickups</span>
                  <span style={{ fontSize: '1.8rem', fontWeight: '800', color: 'var(--primary)' }}>{historyRequests.length} Request{historyRequests.length !== 1 ? 's' : ''}</span>
                </div>
                
                <div style={{ background: 'rgba(255, 255, 255, 0.02)', border: '1px solid var(--border-light)', borderRadius: '12px', padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                  <span style={{ fontSize: '0.75rem', textTransform: 'uppercase', color: 'var(--text-muted)', fontWeight: '600', letterSpacing: '0.5px' }}>Landfill Diverted</span>
                  <span style={{ fontSize: '1.8rem', fontWeight: '800', color: 'var(--secondary)' }}>{(historyRequests.length * 1.25).toFixed(1)} kg</span>
                </div>

                <div style={{ background: 'rgba(255, 255, 255, 0.02)', border: '1px solid var(--border-light)', borderRadius: '12px', padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                  <span style={{ fontSize: '0.75rem', textTransform: 'uppercase', color: 'var(--text-muted)', fontWeight: '600', letterSpacing: '0.5px' }}>CO₂ Prevented</span>
                  <span style={{ fontSize: '1.8rem', fontWeight: '800', color: '#60a5fa' }}>{(historyRequests.length * 2.2).toFixed(1)} kg</span>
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
                  {historyRequests.length === 0 
                    ? "Welcome to SmartWaste! Complete your first pickup request by uploading waste images below and start saving our Earth today!"
                    : `Incredible! By segregating ${historyRequests.length} curbside item${historyRequests.length > 1 ? 's' : ''} using SmartWaste, you prevented ${(historyRequests.length * 2.2).toFixed(1)} kg of CO₂ from polluting the atmosphere. Nature thanks you!`}
                </span>
              </div>
            </div>

            {/* Actual Materials Scanner Panel */}
            <div className="glass-panel" style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
            <div style={{ textAlign: 'center' }}>
              <span className="badge badge-accepted" style={{ fontSize: '0.8rem', padding: '0.4rem 1rem' }}>AI Circular Scanner</span>
              <h2 style={{ fontSize: '2rem', fontWeight: '800', marginTop: '0.5rem' }}>Scan Your Waste</h2>
              <p style={{ color: 'var(--text-muted)' }}>Upload curbside waste images. Scanned files do not overwrite, allowing multiple categories to be identified.</p>
            </div>

            {error && (
              <div className="alert alert-danger">
                <svg style={{ width: '20px', height: '20px', fill: 'none', stroke: 'currentColor', strokeWidth: '2', flexShrink: 0 }} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
                <div>{error}</div>
              </div>
            )}

            {/* Board grid containing scanned items */}
            <div className="scan-grid">
              {scannedItems.map((item) => (
                <div key={item.id} className="scan-card">
                  {/* Status: Scanning with laser line */}
                  {item.status === 'scanning' && (
                    <div className="scan-laser-container">
                      <div className="scan-laser-line"></div>
                      <div className="scan-scanning-overlay">
                        <svg style={{ width: '20px', height: '20px', animation: 'spin 1.5s linear infinite', stroke: 'currentColor', fill: 'none', strokeWidth: '2' }} viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0l3.181 3.183a8.25 8.25 0 0013.803-3.7M4.031 9.865a8.25 8.25 0 0113.803-3.7l3.181 3.182m0-4.991v4.99" />
                        </svg>
                        <span>Analyzing...</span>
                      </div>
                      <img src={item.preview} alt="Scanning preview" className="scan-card-thumb" style={{ opacity: 0.5 }} />
                    </div>
                  )}

                  {/* Status: Success scanned */}
                  {item.status === 'success' && (
                    <>
                      <button 
                        type="button" 
                        className="scan-delete-btn" 
                        onClick={() => deleteScannedItem(item.id)}
                        title="Remove material"
                      >
                        ✕
                      </button>
                      <img src={item.preview} alt="Scanned item" className="scan-card-thumb" />
                      
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                        <span style={{ fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.5px', color: 'var(--text-muted)', fontWeight: '600' }}>Detected Category</span>
                        <span className="text-gradient" style={{ fontSize: '1.25rem', fontWeight: '800', textTransform: 'capitalize' }}>
                          {item.detectedType}
                        </span>
                        
                        <span style={{ fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.5px', color: 'var(--text-muted)', fontWeight: '600', marginTop: '0.25rem' }}>Suggested Disposal</span>
                        <span style={{ fontSize: '0.9rem', fontWeight: '600', color: 'var(--secondary)' }}>
                          {item.disposalMethod}
                        </span>
                      </div>
                    </>
                  )}

                  {/* Status: Failed */}
                  {item.status === 'failed' && (
                    <>
                      <button 
                        type="button" 
                        className="scan-delete-btn" 
                        onClick={() => deleteScannedItem(item.id)}
                      >
                        ✕
                      </button>
                      <div className="scan-laser-container" style={{ background: '#fef2f2', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <span style={{ color: '#ef4444', fontSize: '2.5rem' }}>⚠️</span>
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', textAlign: 'center' }}>
                        <span style={{ color: '#ef4444', fontWeight: 'bold', fontSize: '0.9rem' }}>Scan Failed</span>
                        <span style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>{item.error}</span>
                      </div>
                    </>
                  )}
                </div>
              ))}

              {/* Card drop-zone to add additional materials */}
              <div 
                className="scan-card"
                onClick={() => document.getElementById('batch-file-input').click()}
                onDragOver={handleDragOver}
                onDrop={handleDrop}
                style={{ 
                  borderStyle: 'dashed', 
                  borderColor: 'var(--primary)', 
                  borderWidth: '2px', 
                  background: 'rgba(43, 130, 78, 0.02)', 
                  justifyContent: 'center', 
                  alignItems: 'center', 
                  cursor: 'pointer',
                  minHeight: '235px'
                }}
              >
                <svg style={{ width: '36px', height: '36px', fill: 'none', stroke: 'var(--primary)', strokeWidth: '1.5', marginBottom: '0.5rem' }} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
                </svg>
                <div style={{ textAlign: 'center' }}>
                  <h4 style={{ fontWeight: '700', fontSize: '0.95rem', color: 'var(--primary)' }}>+ Add Material</h4>
                  <p style={{ color: 'var(--text-muted)', fontSize: '0.75rem', marginTop: '0.25rem' }}>Click or drop photo here</p>
                </div>
                <input
                  id="batch-file-input"
                  type="file"
                  accept="image/*"
                  onChange={(e) => { if (e.target.files.length) handleFilesAdded(e.target.files); }}
                  style={{ display: 'none' }}
                  multiple
                />
              </div>
            </div>

            <div style={{ 
              textAlign: 'center', 
              fontSize: '0.85rem', 
              color: '#f59e0b', 
              background: 'rgba(245, 158, 11, 0.04)',
              border: '1px solid rgba(245, 158, 11, 0.1)',
              borderRadius: '8px',
              padding: '0.75rem 1.25rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.5rem',
              maxWidth: '650px',
              margin: '0 auto'
            }}>
              <svg style={{ width: '16px', height: '16px', fill: 'currentColor', flexShrink: 0 }} viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
              </svg>
              <span>Wastes should be separated before taking image and don't mix every waste together</span>
            </div>

            {/* Address inputs & submit batch button - Displays only once at least one item successfully processed */}
            {scannedItems.some(item => item.status === 'success') && (
              <form onSubmit={handleBatchSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem', borderTop: '1px solid var(--border-light)', paddingTop: '1.5rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <svg style={{ width: '20px', height: '20px', stroke: 'var(--primary)', strokeWidth: '2', fill: 'none' }} viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M15 10.5a3 3 0 11-6 0 3 3 0 016 0z" />
                    <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1115 0z" />
                  </svg>
                  <h3 style={{ fontSize: '1.25rem', fontWeight: '700' }}>Schedule Circular Pickup</h3>
                </div>
                
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem', width: '100%' }}>
                    <label className="form-label" style={{ marginBottom: 0 }}>
                      Pickup Location Address <span style={{ color: '#ef4444', fontWeight: 'bold' }}>*</span>
                    </label>
                    <button
                      type="button"
                      onClick={handleGetCurrentLocation}
                      className="nav-btn-secondary"
                      style={{ 
                        padding: '0.3rem 0.75rem', 
                        fontSize: '0.75rem', 
                        display: 'flex', 
                        alignItems: 'center', 
                        gap: '0.25rem',
                        cursor: 'pointer',
                        borderColor: 'var(--primary)',
                        color: 'var(--primary)',
                        background: 'rgba(43, 130, 78, 0.05)'
                      }}
                    >
                      📍 Use Current Location
                    </button>
                  </div>
                  <input
                    type="text"
                    className="form-input"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="Enter detailed address"
                    required
                    style={{
                      borderColor: !location.trim() ? 'rgba(239, 68, 68, 0.4)' : 'var(--primary)',
                      boxShadow: !location.trim() ? '0 0 0 1px rgba(239, 68, 68, 0.2)' : 'none'
                    }}
                  />
                  <span style={{ fontSize: '0.75rem', color: '#fbbf24', marginTop: '0.35rem', display: 'block' }}>
                    ⚠️ An address is required to proceed to the secure UPI payment gateway.
                  </span>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '1rem', flexWrap: 'wrap', gap: '1rem' }}>
                  <div>
                    <span style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>Total items for processing:</span>
                    <strong style={{ display: 'block', fontSize: '1.1rem', color: 'var(--text-main)' }}>
                      {scannedItems.filter(i => i.status === 'success').length} Materials Identified
                    </strong>
                  </div>
                  
                  <button
                    type="submit"
                    className="nav-btn"
                    style={{ padding: '0.9rem 2.25rem', justifyContent: 'center' }}
                    disabled={loading}
                  >
                    {loading ? 'Registering Pickup Batch...' : 'Proceed to Checkout'}
                  </button>
                </div>
              </form>
            )}
            </div>

            {/* Real-time Active Pickups Tracker */}
            {(() => {
              const activePickups = historyRequests.filter(r => 
                r.status === 'PENDING' || r.status === 'ACCEPTED' || (r.status === 'COLLECTED' && !dismissedCollections.includes(r.id))
              );
              return activePickups.length > 0 && (
                <div id="active-collections-tracker" className="glass-panel" style={{ padding: '1.5rem 2rem', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                  <h3 style={{ fontSize: '1.25rem', fontWeight: '800', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    🚚 Your Active Collections ({activePickups.length})
                  </h3>
                  
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                    {activePickups.map((pickup) => (
                      <div key={pickup.id} style={{ 
                        background: 'rgba(255, 255, 255, 0.02)', 
                        border: '1px solid var(--border-light)', 
                        borderRadius: '12px', 
                        padding: '1.25rem',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '1rem'
                      }}>
                        {/* Top Info row */}
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                            <img 
                              src={pickup.image_path.startsWith('http') ? pickup.image_path : `http://127.0.0.1:8000${pickup.image_path}`} 
                              alt={pickup.waste_type}
                              style={{ width: '48px', height: '48px', borderRadius: '8px', objectFit: 'cover', border: '1px solid var(--border-light)' }}
                            />
                            <div>
                              <strong style={{ textTransform: 'capitalize', fontSize: '1rem' }}>{pickup.waste_type} Collection</strong>
                              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Request ID: #{pickup.id}</div>
                            </div>
                          </div>

                          {/* Location directions map button */}
                          <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                            📍 <span style={{ fontWeight: '500' }}>{pickup.location}</span>
                          </div>
                        </div>

                        {/* Step Progress Tracker bar */}
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', margin: '0.5rem 0', position: 'relative' }}>
                          {/* Connecting background line */}
                          <div style={{ 
                            position: 'absolute', 
                            top: '12px', 
                            left: '5%', 
                            right: '5%', 
                            height: '2px', 
                            background: pickup.status === 'COLLECTED' ? 'var(--primary)' : pickup.status === 'ACCEPTED' ? 'linear-gradient(90deg, var(--primary) 50%, var(--border-light) 50%)' : 'var(--border-light)', 
                            zIndex: 1 
                          }}></div>

                          {/* Step 1: Scheduled */}
                          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.4rem', zIndex: 2, width: '30%' }}>
                            <div style={{ width: '24px', height: '24px', borderRadius: '50%', background: 'var(--primary)', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.75rem', fontWeight: 'bold' }}>✓</div>
                            <span style={{ fontSize: '0.75rem', fontWeight: '600', color: 'var(--primary)' }}>Paid & Scheduled</span>
                          </div>

                          {/* Step 2: Driver Assigned */}
                          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.4rem', zIndex: 2, width: '30%' }}>
                            <div style={{ 
                              width: '24px', 
                              height: '24px', 
                              borderRadius: '50%', 
                              background: (pickup.status === 'ACCEPTED' || pickup.status === 'COLLECTED') ? 'var(--secondary)' : 'rgba(255,255,255,0.05)', 
                              border: (pickup.status === 'ACCEPTED' || pickup.status === 'COLLECTED') ? 'none' : '1px solid var(--border-light)',
                              color: (pickup.status === 'ACCEPTED' || pickup.status === 'COLLECTED') ? 'white' : 'var(--text-muted)', 
                              display: 'flex', 
                              alignItems: 'center', 
                              justifyContent: 'center', 
                              fontSize: '0.75rem', 
                              fontWeight: 'bold',
                              animation: pickup.status === 'ACCEPTED' ? 'pulse 1.5s infinite' : 'none'
                            }}>
                              {(pickup.status === 'ACCEPTED' || pickup.status === 'COLLECTED') ? '🚚' : '2'}
                            </div>
                            <span style={{ fontSize: '0.75rem', fontWeight: '600', color: (pickup.status === 'ACCEPTED' || pickup.status === 'COLLECTED') ? 'var(--secondary)' : 'var(--text-muted)' }}>
                              Driver Assigned
                            </span>
                          </div>

                          {/* Step 3: Success */}
                          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.4rem', zIndex: 2, width: '30%' }}>
                            <div style={{ 
                              width: '24px', 
                              height: '24px', 
                              borderRadius: '50%', 
                              background: pickup.status === 'COLLECTED' ? 'var(--primary)' : 'rgba(255,255,255,0.05)', 
                              border: pickup.status === 'COLLECTED' ? 'none' : '1px solid var(--border-light)', 
                              color: pickup.status === 'COLLECTED' ? 'white' : 'var(--text-muted)', 
                              display: 'flex', 
                              alignItems: 'center', 
                              justifyContent: 'center', 
                              fontSize: '0.75rem', 
                              fontWeight: 'bold' 
                            }}>
                              {pickup.status === 'COLLECTED' ? '✓' : '3'}
                            </div>
                            <span style={{ fontSize: '0.75rem', fontWeight: '600', color: pickup.status === 'COLLECTED' ? 'var(--primary)' : 'var(--text-muted)' }}>
                              Collected
                            </span>
                          </div>
                        </div>

                        {/* Driver Details */}
                        {pickup.status === 'ACCEPTED' && (
                          <div style={{ 
                            background: 'rgba(15, 118, 110, 0.04)', 
                            border: '1px solid rgba(15, 118, 110, 0.15)', 
                            borderRadius: '8px', 
                            padding: '0.85rem 1.25rem',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            flexWrap: 'wrap',
                            gap: '1rem',
                            marginTop: '0.5rem'
                          }}>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.15rem' }}>
                               <div style={{ fontSize: '0.7rem', textTransform: 'uppercase', color: 'var(--text-muted)', fontWeight: '600', letterSpacing: '0.5px' }}>Assigned Driver</div>
                              <strong style={{ color: 'var(--text-main)' }}>{pickup.driver_name || 'Driver'}</strong>
                              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Vehicle No: <span style={{ color: 'var(--secondary)', fontWeight: '600' }}>{pickup.driver_vehicle || 'N/A'}</span></div>
                            </div>
                          </div>
                        )}

                        {/* Collection completed notification block */}
                        {pickup.status === 'COLLECTED' && (
                          <div style={{ 
                            background: 'rgba(34, 197, 94, 0.05)', 
                            border: '1px solid rgba(34, 197, 94, 0.2)', 
                            borderRadius: '8px', 
                            padding: '0.85rem 1.25rem',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            flexWrap: 'wrap',
                            gap: '1rem',
                            marginTop: '0.5rem'
                          }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                              <span style={{ fontSize: '1.2rem' }}>🎉</span>
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.15rem', textAlign: 'left' }}>
                                <strong style={{ color: '#22c55e', fontSize: '0.9rem' }}>Pickup Successful!</strong>
                                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>The driver has successfully collected this item and sorting is complete.</span>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => setDismissedCollections(prev => [...prev, pickup.id])}
                              className="nav-btn"
                              style={{ 
                                padding: '0.4rem 1rem', 
                                fontSize: '0.8rem', 
                                background: '#22c55e', 
                                border: 'none',
                                color: 'white',
                                borderRadius: '4px',
                                fontWeight: '600',
                                cursor: 'pointer'
                              }}
                            >
                              Got it!
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()}
        </div>
      )}

        {/* Step: Premium Checkout */}
        {step === 'checkout' && (
          <div className="glass-panel" style={{ 
            display: 'flex', 
            flexDirection: 'row', 
            padding: '0', 
            maxWidth: '900px', 
            margin: '0 auto', 
            borderRadius: '16px', 
            overflow: 'hidden', 
            border: '1px solid rgba(43,130,78,0.15)',
            boxShadow: '0 25px 55px rgba(0, 0, 0, 0.12)',
            minHeight: '480px'
          }}>
            {/* Left Sidebar (Dark Green Eco styled) */}
            <div style={{ 
              width: '35%', 
              background: 'linear-gradient(135deg, #1e5c36 0%, #2b824e 100%)', 
              color: 'white', 
              padding: '2rem 1.5rem', 
              display: 'flex', 
              flexDirection: 'column', 
              justifyContent: 'space-between',
              position: 'relative',
              overflow: 'hidden'
            }}>
              {/* Subtle background glow leaf design elements */}
              <div style={{ position: 'absolute', top: '-50px', right: '-50px', width: '150px', height: '150px', borderRadius: '50%', background: 'rgba(255,255,255,0.06)', filter: 'blur(30px)' }}></div>
              <div style={{ position: 'absolute', bottom: '-80px', left: '-80px', width: '200px', height: '200px', borderRadius: '50%', background: 'rgba(0,0,0,0.15)', filter: 'blur(40px)' }}></div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem', zIndex: 2 }}>
                {/* W WasteAI Header */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                  <div style={{ width: '40px', height: '40px', background: 'rgba(255,255,255,0.18)', borderRadius: '10px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: '800', fontSize: '1.25rem', border: '1px solid rgba(255,255,255,0.15)' }}>
                    W
                  </div>
                  <strong style={{ fontSize: '1.35rem', letterSpacing: '-0.5px' }}>WasteAI</strong>
                </div>

                {/* Price summary box */}
                <div style={{ background: 'rgba(255,255,255,0.13)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '12px', padding: '1.25rem 1.5rem', display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                  <span style={{ fontSize: '0.85rem', color: 'rgba(255,255,255,0.7)', fontWeight: '500' }}>Price Summary</span>
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.25rem', marginTop: '0.25rem' }}>
                    <span style={{ fontSize: '2rem', fontWeight: '800' }}>₹150</span>
                    <span style={{ fontSize: '0.85rem', opacity: 0.8 }}>.00</span>
                  </div>
                </div>

                {/* Using as phone number section */}
                <div style={{ background: 'rgba(255,255,255,0.07)', borderRadius: '8px', padding: '0.75rem 1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.85rem', border: '1px solid rgba(255,255,255,0.05)' }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', opacity: 0.9 }}>
                    👤 Using as {user ? user.username : 'devi'}
                  </span>
                  <span style={{ opacity: 0.7 }}>❯</span>
                </div>
              </div>

              {/* Eco themed custom SVG graphics at bottom left to feel premium */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', zIndex: 2, marginTop: '2rem' }}>
                <svg style={{ width: '100%', height: '110px', fill: 'none', stroke: 'rgba(255,255,255,0.15)', strokeWidth: '1.5' }} viewBox="0 0 100 40">
                  <path d="M 0,35 Q 25,20 50,30 T 100,20 L 100,40 L 0,40 Z" fill="rgba(255,255,255,0.03)" />
                  <circle cx="50" cy="15" r="8" stroke="rgba(255,255,255,0.3)" />
                  <path d="M 46,15 L 49,18 L 55,12" stroke="rgba(255,255,255,0.4)" strokeWidth="2.5" />
                  <path d="M 10,25 Q 30,12 60,20 T 90,15" />
                </svg>
                <div style={{ fontSize: '0.75rem', opacity: 0.75, display: 'flex', alignItems: 'center', gap: '0.4rem', justifyContent: 'center' }}>
                  🛡️ Secured by <strong>Razorpay</strong>
                </div>
              </div>
            </div>

            {/* Right Form Area */}
            <div style={{ 
              width: '65%', 
              background: '#ffffff', 
              display: 'flex',
              flexDirection: 'row'
            }}>
              {/* Tabs sidebar */}
              <div style={{ 
                width: '32%', 
                background: '#f8faf9', 
                borderRight: '1px solid rgba(43,130,78,0.08)',
                display: 'flex',
                flexDirection: 'column',
                padding: '1.5rem 0'
              }}>
                <span style={{ fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.5px', color: 'var(--text-muted)', fontWeight: '700', padding: '0 1.25rem 0.75rem' }}>
                  Payment Methods
                </span>
                
                {[
                  { id: 'cards', label: 'Cards', icon: '💳' },
                  { id: 'upi', label: 'UPI QR Code', icon: '📱' },
                  { id: 'netbanking', label: 'Netbanking', icon: '🏦' },
                  { id: 'wallet', label: 'Wallet', icon: '💼' }
                ].map(tab => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setPaymentTab(tab.id);
                      setError(null);
                    }}
                    style={{
                      border: 'none',
                      background: paymentTab === tab.id ? 'rgba(43,130,78,0.06)' : 'transparent',
                      color: paymentTab === tab.id ? 'var(--primary)' : 'var(--text-main)',
                      padding: '0.9rem 1.25rem',
                      textAlign: 'left',
                      fontWeight: paymentTab === tab.id ? '700' : '500',
                      cursor: 'pointer',
                      fontSize: '0.9rem',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.6rem',
                      borderLeft: paymentTab === tab.id ? '3px solid var(--primary)' : '3px solid transparent',
                      transition: 'all 0.15s ease'
                    }}
                  >
                    <span>{tab.icon}</span> {tab.label}
                  </button>
                ))}
              </div>

              {/* Tab details area */}
              <div style={{ 
                width: '68%', 
                padding: '2rem 1.75rem',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                minHeight: '430px'
              }}>
                <div>
                  {error && (
                    <div className="alert alert-danger" style={{ padding: '0.75rem', fontSize: '0.85rem', marginBottom: '1.25rem' }}>
                      {error}
                    </div>
                  )}

                  {/* CARDS DETAIL TAB */}
                  {paymentTab === 'cards' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                      <div>
                        <h3 style={{ fontSize: '1.1rem', fontWeight: '800', color: 'var(--text-main)' }}>Add a new card</h3>
                        <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.15rem' }}>Enter any mock details for successful sandbox validation.</p>
                      </div>

                      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                        {/* Card number */}
                        <div style={{ position: 'relative' }}>
                          <input 
                            type="text" 
                            className="form-input" 
                            placeholder="Card Number"
                            value={cardNumber}
                            onChange={handleCardNumberChange}
                            maxLength={19}
                            style={{ paddingRight: '3.5rem', background: '#fcfdfe' }}
                          />
                          <span style={{ position: 'absolute', right: '1rem', top: '50%', transform: 'translateY(-50%)', fontSize: '1.1rem' }}>💳</span>
                        </div>

                        {/* Expiry & CVV */}
                        <div style={{ display: 'flex', gap: '1rem' }}>
                          <input 
                            type="text" 
                            className="form-input" 
                            placeholder="MM / YY"
                            value={cardExpiry}
                            onChange={handleExpiryChange}
                            maxLength={5}
                            style={{ flex: 1, textAlign: 'center', background: '#fcfdfe' }}
                          />
                          <input 
                            type="password" 
                            className="form-input" 
                            placeholder="CVV"
                            value={cardCvv}
                            onChange={(e) => setCardCvv(e.target.value.replace(/\D/g, '').substring(0, 4))}
                            maxLength={4}
                            style={{ flex: 1, textAlign: 'center', background: '#fcfdfe' }}
                          />
                        </div>

                        {/* Holder name */}
                        <input 
                          type="text" 
                          className="form-input" 
                          placeholder="Card Holder Name"
                          value={cardName}
                          onChange={(e) => setCardName(e.target.value)}
                          style={{ background: '#fcfdfe' }}
                        />

                        {/* Save card checkbox */}
                        <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.8rem', color: 'var(--text-muted)', cursor: 'pointer', marginTop: '0.2rem' }}>
                          <input type="checkbox" defaultChecked style={{ accentColor: 'var(--primary)' }} />
                          Save this card as per RBI guidelines
                        </label>
                      </div>
                    </div>
                  )}

                  {/* UPI QR TAB */}
                  {paymentTab === 'upi' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', alignItems: 'center' }}>
                      <div style={{ textAlign: 'center', width: '100%' }}>
                        <h3 style={{ fontSize: '1.1rem', fontWeight: '800', color: 'var(--text-main)' }}>Pay using UPI QR Scanner</h3>
                        <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.15rem' }}>Scan using your UPI app or click the button below to confirm.</p>
                      </div>

                      {/* Framed QR Code image */}
                      <div style={{ 
                        position: 'relative', 
                        width: '180px', 
                        height: '180px', 
                        borderRadius: '12px',
                        border: '4px solid var(--primary)',
                        padding: '6px',
                        background: '#ffffff',
                        boxShadow: '0 8px 24px rgba(43,130,78,0.1)',
                        overflow: 'hidden'
                      }}>
                        {/* Laser scan animation overlay */}
                        <div style={{
                          position: 'absolute',
                          top: 0,
                          left: 0,
                          width: '100%',
                          height: '4px',
                          background: 'rgba(34, 197, 94, 0.85)',
                          boxShadow: '0 0 12px #22c55e, 0 0 4px #22c55e',
                          zIndex: 5,
                          animation: 'laserMove 2.2s linear infinite'
                        }}></div>
                        
                        <img 
                          src={upiImg} 
                          alt="UPI QR Scanner" 
                          style={{ width: '100%', height: '100%', objectFit: 'contain', borderRadius: '6px' }} 
                        />
                      </div>

                      {/* Expiry Timer */}
                      <div style={{ 
                        fontSize: '0.8rem', 
                        color: timeLeft < 30 ? '#ef4444' : '#eab308',
                        background: timeLeft < 30 ? 'rgba(239, 68, 68, 0.05)' : 'rgba(234, 179, 8, 0.05)',
                        border: timeLeft < 30 ? '1px solid rgba(239, 68, 68, 0.15)' : '1px solid rgba(234, 179, 8, 0.15)',
                        borderRadius: '20px',
                        padding: '0.25rem 1rem',
                        fontWeight: '700',
                        marginTop: '0.25rem',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.3rem'
                      }}>
                        ⏱️ Time remaining: {formatTime(timeLeft)}
                      </div>
                    </div>
                  )}

                  {/* NETBANKING TAB */}
                  {paymentTab === 'netbanking' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                      <div>
                        <h3 style={{ fontSize: '1.1rem', fontWeight: '800', color: 'var(--text-main)' }}>Select Bank</h3>
                        <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.15rem' }}>Choose your netbanking account to proceed.</p>
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.75rem' }}>
                        {[
                          { id: 'sbi', name: 'SBI', icon: '🏦' },
                          { id: 'hdfc', name: 'HDFC', icon: '🏦' },
                          { id: 'icici', name: 'ICICI', icon: '🏦' },
                          { id: 'axis', name: 'AXIS', icon: '🏦' }
                        ].map(bank => (
                          <button
                            key={bank.id}
                            type="button"
                            onClick={() => {
                              setSelectedBank(bank.id);
                              setError(null);
                            }}
                            className={`bank-grid-btn ${selectedBank === bank.id ? 'selected' : ''}`}
                            style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', justifyContent: 'center' }}
                          >
                            <span>{bank.icon}</span> {bank.name}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* WALLETS TAB */}
                  {paymentTab === 'wallet' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                      <div>
                        <h3 style={{ fontSize: '1.1rem', fontWeight: '800', color: 'var(--text-main)' }}>Choose Wallet</h3>
                        <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.15rem' }}>Select your preferred wallet provider.</p>
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.75rem' }}>
                        {[
                          { id: 'paytm', name: 'Paytm', icon: '💼' },
                          { id: 'phonepe', name: 'PhonePe', icon: '💼' },
                          { id: 'amazon', name: 'Amazon Pay', icon: '💼' },
                          { id: 'gpay', name: 'Google Pay', icon: '💼' }
                        ].map(wallet => (
                          <button
                            key={wallet.id}
                            type="button"
                            onClick={() => {
                              setSelectedBank(wallet.id);
                              setError(null);
                            }}
                            className={`bank-grid-btn ${selectedBank === wallet.id ? 'selected' : ''}`}
                            style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', justifyContent: 'center' }}
                          >
                            <span>{wallet.icon}</span> {wallet.name}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Confirm Checkout Button Footer */}
                <div style={{ display: 'flex', gap: '1rem', marginTop: '1.5rem', borderTop: '1px solid rgba(0,0,0,0.06)', paddingTop: '1.25rem' }}>
                  <button
                    type="button"
                    onClick={resetFlow}
                    className="nav-btn-secondary"
                    style={{ flex: 1, padding: '0.75rem', borderRadius: '8px' }}
                    disabled={loading}
                  >
                    Cancel
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (paymentTab === 'cards') {
                        if (!cardNumber.trim() || !cardExpiry.trim() || !cardCvv.trim() || !cardName.trim()) {
                          setError('Please fill in all card details (Card Number, Expiry, CVV, and Holder Name) to validate.');
                          return;
                        }
                      }
                      if (paymentTab === 'netbanking' || paymentTab === 'wallet') {
                        if (!selectedBank) {
                          setError('Please select an account provider to continue.');
                          return;
                        }
                      }
                      simulatePaymentSuccess();
                    }}
                    className="nav-btn"
                    style={{ 
                      flex: 2, 
                      padding: '0.75rem', 
                      borderRadius: '8px', 
                      justifyContent: 'center',
                      background: '#12251a',
                      color: '#ffffff'
                    }}
                    disabled={loading}
                  >
                    {loading ? 'Verifying...' : `Pay ₹${razorpayAmount}.00`}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Step: Confirmed screen */}
        {step === 'confirmed' && (
          <div className="glass-panel text-center" style={{ 
            display: 'flex', 
            flexDirection: 'column', 
            gap: '2.5rem', 
            padding: '3.5rem 2rem', 
            maxWidth: '600px', 
            margin: '0 auto',
            borderRadius: '24px',
            position: 'relative',
            overflow: 'hidden',
            background: 'radial-gradient(circle at top right, rgba(43, 130, 78, 0.08), var(--bg-card) 60%)',
            boxShadow: 'var(--shadow-premium), 0 20px 50px rgba(43, 130, 78, 0.06)'
          }}>
            <style>{`
              @keyframes bounceCheck {
                0% { transform: scale(0.3); opacity: 0; }
                50% { transform: scale(1.1); }
                70% { transform: scale(0.9); }
                100% { transform: scale(1); opacity: 1; }
              }
              @keyframes ripple {
                0% { transform: scale(0.95); opacity: 0.8; }
                100% { transform: scale(1.3); opacity: 0; }
              }
              .success-pulse-ring {
                position: absolute;
                border: 2px solid rgba(43, 130, 78, 0.2);
                border-radius: 50%;
                animation: ripple 2s cubic-bezier(0.25, 0, 0, 1) infinite;
              }
              .success-pulse-ring:nth-child(2) {
                animation-delay: 0.6s;
              }
              .receipt-paper {
                background: #ffffff;
                border: 1px solid rgba(43, 130, 78, 0.12);
                border-radius: 16px;
                padding: 1.5rem;
                position: relative;
                box-shadow: 0 4px 20px rgba(0, 0, 0, 0.02);
              }
              .receipt-paper::before {
                content: '';
                position: absolute;
                bottom: -6px;
                left: 0;
                width: 100%;
                height: 6px;
                background-image: linear-gradient(135deg, transparent 45%, #ffffff 45%, #ffffff 55%, transparent 55%),
                                  linear-gradient(45deg, transparent 45%, #ffffff 45%, #ffffff 55%, transparent 55%);
                background-size: 12px 6px;
                background-repeat: repeat-x;
              }
              .receipt-row {
                display: flex;
                justify-content: space-between;
                font-size: 0.9rem;
                padding: 0.5rem 0;
                border-bottom: 1px solid rgba(0, 0, 0, 0.03);
              }
              .receipt-row:last-of-type {
                border-bottom: none;
              }
            `}</style>

            {/* Glowing Eco Circle badge */}
            <div style={{ position: 'relative', alignSelf: 'center', width: '100px', height: '100px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <div className="success-pulse-ring" style={{ width: '100%', height: '100%' }}></div>
              <div className="success-pulse-ring" style={{ width: '100%', height: '100%' }}></div>
              <div style={{ 
                width: '80px', 
                height: '80px', 
                borderRadius: '50%', 
                backgroundColor: 'rgba(43, 130, 78, 0.1)', 
                color: 'var(--primary)', 
                fontSize: '2.5rem', 
                display: 'flex', 
                alignItems: 'center', 
                justifyContent: 'center', 
                zIndex: 5,
                animation: 'bounceCheck 0.8s cubic-bezier(0.34, 1.56, 0.64, 1) forwards',
                boxShadow: '0 8px 24px rgba(43, 130, 78, 0.15)',
                border: '3px solid #ffffff'
              }}>
                <svg style={{ width: '38px', height: '38px', stroke: 'currentColor', strokeWidth: '3.5', fill: 'none' }} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                </svg>
              </div>
            </div>

            <div>
              <span className="badge badge-collected" style={{ fontSize: '0.8rem', padding: '0.4rem 1.25rem', marginBottom: '0.5rem' }}>Transaction Succeeded</span>
              <h2 className="text-gradient" style={{ fontSize: '2.25rem', fontWeight: '800', letterSpacing: '-0.5px', marginTop: '0.25rem' }}>Pickup Confirmed & Scheduled!</h2>
              <p style={{ color: 'var(--text-muted)', maxWidth: '480px', margin: '0.5rem auto 0', fontSize: '0.95rem' }}>
                Thank you for segregating your waste! A collection driver has been assigned to your batch and will arrive shortly to recover your materials.
              </p>
            </div>

            {/* High fidelity Receipt Invoice Summary */}
            <div className="receipt-paper" style={{ textAlign: 'left', display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px dashed rgba(0,0,0,0.08)', paddingBottom: '0.75rem', marginBottom: '0.5rem' }}>
                <span style={{ fontSize: '0.85rem', fontWeight: '700', textTransform: 'uppercase', color: 'var(--text-muted)', letterSpacing: '0.5px' }}>Payment Receipt</span>
                <span style={{ color: 'var(--success)', fontWeight: '700', fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                  🛡️ Razorpay Secured
                </span>
              </div>

              <div className="receipt-row">
                <span style={{ color: 'var(--text-muted)' }}>Transaction Reference:</span>
                <strong style={{ color: 'var(--text-main)', fontFamily: 'monospace', fontSize: '0.95rem' }}>
                  {razorpayOrderId ? razorpayOrderId.replace('order_', 'TXN-') : `TXN-${Math.floor(100000 + Math.random() * 900000)}`}
                </strong>
              </div>

              <div className="receipt-row">
                <span style={{ color: 'var(--text-muted)' }}>Service Merchant:</span>
                <strong style={{ color: 'var(--text-main)' }}>SmartWaste Circular Services Ltd.</strong>
              </div>

              <div className="receipt-row">
                <span style={{ color: 'var(--text-muted)' }}>Curbside Pickup Location:</span>
                <strong style={{ color: 'var(--text-main)', maxWidth: '280px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={location}>
                  {location || "Your Registered Coordinates"}
                </strong>
              </div>

              <div style={{ borderTop: '1px solid rgba(0,0,0,0.06)', marginTop: '0.5rem', paddingTop: '0.75rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ color: 'var(--text-main)', fontWeight: '600' }}>Amount Charged:</span>
                <span style={{ fontSize: '1.3rem', fontWeight: '800', color: 'var(--primary)' }}>₹ {razorpayAmount}.00</span>
              </div>
            </div>

            {/* Preparation Check list cards */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', textAlign: 'left', background: 'rgba(43, 130, 78, 0.02)', padding: '1.25rem', borderRadius: '12px', border: '1px dashed var(--border-light)' }}>
              <div style={{ fontWeight: '700', fontSize: '0.9rem', color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                💡 Collection Instructions:
              </div>
              <ul style={{ paddingLeft: '1.2rem', margin: 0, fontSize: '0.8rem', color: 'var(--text-muted)', display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                <li>Keep organic and non-recyclable materials in separate bags.</li>
                <li>Ensure the bins are placed outside or in an accessible curbside location.</li>
                <li>The assigned driver will coordinate with you via phone before arrival.</li>
              </ul>
            </div>

            {/* Buttons Layout */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginTop: '1rem', alignItems: 'center' }}>
              <div style={{ display: 'flex', gap: '1rem', width: '100%', justifyContent: 'center', flexWrap: 'wrap' }}>
                
                {/* Secondary Button: Track Live Collection Progress */}
                <button
                  type="button"
                  onClick={() => navigate('/history')}
                  className="nav-btn-secondary"
                  style={{ 
                    padding: '0.85rem 1.75rem', 
                    borderRadius: '10px', 
                    display: 'flex', 
                    alignItems: 'center', 
                    gap: '0.5rem', 
                    fontSize: '0.95rem',
                    boxShadow: '0 4px 12px rgba(0,0,0,0.02)'
                  }}
                >
                  Track Live Collection 🚚
                </button>

                {/* Primary Button: Scan New Batch */}
                <button
                  type="button"
                  onClick={resetFlow}
                  className="nav-btn"
                  style={{ 
                    padding: '0.85rem 2rem', 
                    borderRadius: '10px', 
                    display: 'flex', 
                    alignItems: 'center', 
                    gap: '0.5rem', 
                    fontSize: '0.95rem',
                    fontWeight: '700',
                    background: 'linear-gradient(135deg, var(--primary) 0%, var(--primary-hover) 100%)',
                    boxShadow: '0 8px 20px -8px rgba(43, 130, 78, 0.4)'
                  }}
                >
                  Scan New Batch
                </button>

              </div>
              
              <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                Need help? Contact support on <strong>support@smartwaste.org</strong>
              </span>
            </div>

          </div>
        )}

      </div>
    </div>
  );
};

export default UserDashboard;
