import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import './CatCursor.css';

export default function CatCursor() {
  const [position, setPosition] = useState({ x: -100, y: -100 });
  const [isTransforming, setIsTransforming] = useState(false);
  const location = useLocation();

  // 1. Track the mouse position silently (so we know where to put the cat when the URL changes)
  useEffect(() => {
    const handleMouseMove = (e) => {
      setPosition({ x: e.clientX, y: e.clientY });
    };
    window.addEventListener('mousemove', handleMouseMove);
    return () => window.removeEventListener('mousemove', handleMouseMove);
  }, []);

  // 2. Trigger the animation ONLY when the URL (location.pathname) changes
  useEffect(() => {
    // Don't run on the very first load if you don't want it to pop immediately
    // (If you want it on load, just remove the 'if' statement below)
    if (position.x !== -100) {
      setIsTransforming(true);
      const timer = setTimeout(() => setIsTransforming(false), 800);
      return () => clearTimeout(timer);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname]);

  return (
    <div 
      className={`cat-cursor ${isTransforming ? 'transforming' : ''}`} 
      style={{ left: `${position.x}px`, top: `${position.y}px` }}
    />
  );
}