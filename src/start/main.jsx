import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import '@fontsource-variable/anek-tamil';
import '../shared/brand.css';
import '../tailor/tailor.css';
import '../shared/look.css';
import '../shared/soft.css';

createRoot(document.getElementById('root')).render(<StrictMode><App /></StrictMode>);
