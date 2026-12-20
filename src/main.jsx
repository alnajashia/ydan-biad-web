import React from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { LanguageProvider } from './i18n/LanguageContext';

function setRoundedFavicon(src, radiusRatio = 0.25) {
  const img = new Image();
  img.onload = () => {
    const size = 64;
    const radius = size * radiusRatio;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(0, 0, size, size, radius);
    } else {
      ctx.moveTo(radius, 0);
      ctx.arcTo(size, 0, size, size, radius);
      ctx.arcTo(size, size, 0, size, radius);
      ctx.arcTo(0, size, 0, 0, radius);
      ctx.arcTo(0, 0, size, 0, radius);
      ctx.closePath();
    }
    ctx.clip();
    ctx.drawImage(img, 0, 0, size, size);

    let link = document.querySelector("link[rel='icon']");
    if (!link) {
      link = document.createElement('link');
      link.rel = 'icon';
      document.head.appendChild(link);
    }
    link.type = 'image/png';
    link.href = canvas.toDataURL('image/png');
  };
  img.src = src;
}

setRoundedFavicon('/logo-ydan-biad.png', 0.25);

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <LanguageProvider>
      <App />
    </LanguageProvider>
  </React.StrictMode>,
);
