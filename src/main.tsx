import React from 'react';
import ReactDOM from 'react-dom/client';
import { RouterProvider } from 'react-router-dom';
import { ToastProvider } from '@shared/core/hooks/useToast';
import { ToastContainer } from '@shared/core/components/Toast';
import { router } from './router';
import './index.css';
import '@shared/core/styles/responsive.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ToastProvider>
      <RouterProvider router={router} />
      <ToastContainer />
    </ToastProvider>
  </React.StrictMode>,
);
