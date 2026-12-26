import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
// Fonts are bundled with the app so it works on the factory network without internet.
// Anek: one family for Tamil, Latin and figures.
import '@fontsource-variable/anek-tamil';
import '../shared/brand.css';
import '../tailor/tailor.css';
import '../supervisor/supervisor.css';
import '../shared/tables.css';
import './admin.css';
import '../shared/menu.css';
import '../shared/look.css';
import '../shared/soft.css';

createRoot(document.getElementById('root')).render(<StrictMode><App /></StrictMode>);
