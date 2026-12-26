import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
// Fonts are bundled with the app so it works on the factory network without internet.
// Anek: one family for Tamil, Latin and figures.
import '@fontsource-variable/anek-tamil';
import '../shared/tables.css';
import '../shared/brand.css';
import './tailor.css';
import './tailor-mode.css';
import '../shared/look.css';
import '../shared/soft.css';

createRoot(document.getElementById('root')).render(<StrictMode><App /></StrictMode>);
