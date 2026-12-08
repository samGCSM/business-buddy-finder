import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import './index.css'
import { dropStaleLocalSession } from './lib/session'

dropStaleLocalSession();

createRoot(document.getElementById("root")!).render(<App />);
