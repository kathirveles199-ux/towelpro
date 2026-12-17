import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
// Fonts are bundled with the app so it works on the factory network without internet.
import '@fontsource/hind-madurai/400.css';
import '@fontsource/hind-madurai/600.css';
import '@fontsource/hind-madurai/700.css';
import './tailor.css';
import './tailor-mode.css';

createRoot(document.getElementById('root')).render(<StrictMode><App /></StrictMode>);
