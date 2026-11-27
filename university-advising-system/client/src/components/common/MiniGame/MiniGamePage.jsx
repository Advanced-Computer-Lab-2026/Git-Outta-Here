import React from 'react';
import { useNavigate } from 'react-router-dom';
import InteractiveLoadingScreen from '../../../components/common/LoadingScreen/InteractiveLoadingScreen';

export default function MiniGamePage({ wrapperClass = 'admin-users', fallbackPath = '/' }) {
  const navigate = useNavigate();

  const handleExit = () => {
    if (window.history.length > 1) {
      navigate(-1);
    } else {
      navigate(fallbackPath, { replace: true });
    }
  };

  return (
    <div className={wrapperClass}>
      <InteractiveLoadingScreen
        manualMode
        isReady
        skipLabel="Exit"
        onSkip={handleExit}
      />
    </div>
  );
}