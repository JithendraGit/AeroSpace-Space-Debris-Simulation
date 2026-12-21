import React from 'react';
import { createRoot } from 'react-dom/client';
import './styles/theme.css';
import './styles/typography.css';
import './styles/animations.css';
import './styles/layout.css';
import App from './App.jsx';
createRoot(document.getElementById('root')).render(<App />);