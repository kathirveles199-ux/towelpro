import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
// Fonts are bundled with the app so it works on the factory network without internet.
// Manrope (Latin) and Hind Madurai (Tamil, plus its Latin for Tamil screens), only the weights used.
import '@fontsource/manrope/latin-400.css';
import '@fontsource/manrope/latin-600.css';
import '@fontsource/manrope/latin-700.css';
import '@fontsource/hind-madurai/400.css';
import '@fontsource/hind-madurai/600.css';
import '@fontsource/hind-madurai/700.css';
import '../shared/brand.css';
import '../tailor/tailor.css';
import '../supervisor/supervisor.css';
import '../shared/tables.css';
import './admin.css';
import '../shared/menu.css';

createRoot(document.getElementById('root')).render(<StrictMode><App /></StrictMode>);
