import { useEffect } from 'react';
import { STORE } from '../utils/constants';

export const usePageTitle = (title) => {
  useEffect(() => {
    document.title = title ? `${title} | ${STORE.name}` : `${STORE.name}: skincare in five simple steps`;
  }, [title]);
};
