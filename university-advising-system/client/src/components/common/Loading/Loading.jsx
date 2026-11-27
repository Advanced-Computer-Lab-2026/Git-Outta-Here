import React from 'react';

import './Loading.css';
export default function Loading({ message = 'Loading details...' }) {
  return (
    <div className="loading__div-1">
      <div className="loading__div-2"/>
      <p className="loading__p-1">{message}</p>
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}
