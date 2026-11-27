import React, { useEffect, useRef, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { useGlobalLoading } from '../../../context/LoadingContext';
import InteractiveLoadingScreen from './InteractiveLoadingScreen';

export default function RouteLoadingGate({ children, wrapperClass = 'admin-users' }) {
  const { pathname } = useLocation();
  const { isLoading } = useGlobalLoading();
  const [showLoader, setShowLoader] = useState(false);
  const routeChangedRef = useRef(true);

  useEffect(() => {
    routeChangedRef.current = true;
    setShowLoader(false);
  }, [pathname]);

  useEffect(() => {
    if (isLoading && routeChangedRef.current) {
      routeChangedRef.current = false;
      setShowLoader(true);
    }
  }, [isLoading]);

  return (
    <>
      {showLoader && (
        <div className={wrapperClass}>
          <InteractiveLoadingScreen
            isReady={!isLoading}
            onSkip={() => setShowLoader(false)}
            label="Loading page…"
          />
        </div>
      )}
      <div style={showLoader ? { display: 'none' } : undefined}>
        {children ?? <Outlet />}
      </div>
    </>
  );
}