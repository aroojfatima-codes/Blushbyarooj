import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

// Sends guests to sign in, then back to the page they wanted
const ProtectedRoute = ({ children, reason }) => {
  const { user } = useAuth();
  const { pathname, search } = useLocation();
  return user ? children : <Navigate to="/signin" replace state={{ from: pathname + search, reason }} />;
};

export default ProtectedRoute;
