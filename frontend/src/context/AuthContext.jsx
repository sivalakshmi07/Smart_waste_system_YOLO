import React, { createContext, useState, useEffect, useContext } from 'react';
import api from '../api';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState(null);

  useEffect(() => {
    // Check if user session exists in localStorage
    const savedUser = localStorage.getItem('user');
    const token = localStorage.getItem('access_token');
    
    if (savedUser && token) {
      try {
        setUser(JSON.parse(savedUser));
      } catch (e) {
        localStorage.removeItem('user');
      }
    }
    setLoading(false);
  }, []);

  const login = async (username, password) => {
    setLoading(true);
    setAuthError(null);
    try {
      const response = await api.post('/auth/login/', { username, password });
      const { access, refresh } = response.data;
      
      localStorage.setItem('access_token', access);
      localStorage.setItem('refresh_token', refresh);
      
      // Since Django REST Framework SimpleJWT TokenObtainPairView returns tokens,
      // we can decode the token or fetch user profile. 
      // For now, let's parse the JWT to extract user details or make a quick query,
      // or simply save the decoded payload. Let's decode the JWT token payload.
      const payloadBase64 = access.split('.')[1];
      const decodedPayload = JSON.parse(atob(payloadBase64));
      
      const loggedUser = {
        id: decodedPayload.user_id,
        username: username,
        role: decodedPayload.role || 'USER', // Ensure backend returns role in custom claim, or default to USER
      };
      
      // Let's also check if user role is in the claims. Let's look up or let's allow setting role.
      // Wait, we can query a profile endpoint or let SimpleJWT include custom claims.
      // Let's save the user object.
      localStorage.setItem('user', JSON.stringify(loggedUser));
      setUser(loggedUser);
      setLoading(false);
      return loggedUser;
    } catch (error) {
      setLoading(false);
      const errMsg = error.response?.data?.detail || 'Login failed. Please check credentials.';
      setAuthError(errMsg);
      throw new Error(errMsg);
    }
  };

  const register = async (formData) => {
    setLoading(true);
    setAuthError(null);
    try {
      // Form data could be multipart (if driver license image is attached)
      const response = await api.post('/auth/register/', formData, {
        headers: {
          'Content-Type': formData instanceof FormData ? 'multipart/form-data' : 'application/json'
        }
      });
      setLoading(false);
      return response.data; // Should return { message, user_id }
    } catch (error) {
      setLoading(false);
      const errors = error.response?.data || { error: 'Registration failed.' };
      setAuthError(errors);
      throw errors;
    }
  };

  const verifyOtp = async (userId, otp) => {
    setLoading(true);
    setAuthError(null);
    try {
      const response = await api.post('/auth/verify-otp/', { user_id: userId, otp });
      
      if (response.data.pending_approval) {
        setLoading(false);
        return { pendingApproval: true, message: response.data.message };
      }
      
      const { access, refresh } = response.data;
      
      localStorage.setItem('access_token', access);
      localStorage.setItem('refresh_token', refresh);
      
      const payloadBase64 = access.split('.')[1];
      const decodedPayload = JSON.parse(atob(payloadBase64));
      
      // Fetch or decode user details
      const loggedUser = {
        id: decodedPayload.user_id,
        username: decodedPayload.username || 'User',
        role: decodedPayload.role || 'USER',
      };
      
      localStorage.setItem('user', JSON.stringify(loggedUser));
      setUser(loggedUser);
      setLoading(false);
      return loggedUser;
    } catch (error) {
      setLoading(false);
      const errMsg = error.response?.data?.error || 'Verification failed. Invalid OTP.';
      setAuthError(errMsg);
      throw new Error(errMsg);
    }
  };

  const logout = () => {
    localStorage.removeItem('access_token');
    localStorage.removeItem('refresh_token');
    localStorage.removeItem('user');
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, authError, login, register, verifyOtp, logout, setUser }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
