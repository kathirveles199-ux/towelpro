import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
// Fonts are bundled with the app so it works on the factory network without internet.
import '@fontsource/mukta-malar/400.css';
import '@fontsource/mukta-malar/600.css';
import '@fontsource/mukta-malar/700.css';
import '@fontsource/mukta-malar/800.css';
import './tailor.css';

createRoot(document.getElementById('root')).render(<StrictMode><App /></StrictMode>);
