import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App.jsx';

if (import.meta.env.VITE_COMPANY_NAME) document.title = `${import.meta.env.VITE_COMPANY_NAME} · Employee Loans`;

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
