import React from 'react';
import ReactDOM from 'react-dom/client';
import { Toaster } from 'react-hot-toast';
import { AuthProvider } from './app/auth';
import { AppRouter } from './app/router';
import './styles/globals.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <AuthProvider>
      <Toaster
        position="top-right"
        toastOptions={{
          duration: 4000,
          style: {
            background: '#1e293b',
            color: '#f1f5f9',
            borderRadius: '0.75rem',
            padding: '12px 16px',
            fontSize: '13px',
            boxShadow: '0 10px 38px -10px rgba(0,0,0,0.35), 0 0 0 1px rgba(255,255,255,0.06)',
          },
          success: { iconTheme: { primary: '#9C4D23', secondary: '#f1f5f9' } },
          error: { iconTheme: { primary: '#e11d48', secondary: '#f1f5f9' } },
        }}
      />
      <AppRouter />
    </AuthProvider>
  </React.StrictMode>
);
