import React from 'react';
import { useAuth } from '../context/AuthContext';
import ProtectedRoute from './ProtectedRoute';
import { EmptyState } from './UI/Bits';

const AdminRoute = ({ children }) => {
  const { isAdmin } = useAuth();
  return (
    <ProtectedRoute reason="Sign in with an admin account to manage the store.">
      {isAdmin ? children : (
        <EmptyState wholePage title="This page is for store admins" action="Back to the shop" to="/products">
          You are signed in with a customer account. Sign out and use an admin account to manage the store.
        </EmptyState>
      )}
    </ProtectedRoute>
  );
};

export default AdminRoute;
