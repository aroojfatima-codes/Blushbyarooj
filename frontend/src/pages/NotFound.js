import React from 'react';
import { usePageTitle } from '../hooks/usePageTitle';
import { EmptyState } from '../components/UI/Bits';
import Button from '../components/UI/Button';

const NotFound = () => {
  usePageTitle('Page not found');
  return (
    <EmptyState wholePage image="/images/products/generic.svg" title="This page does not exist" action="Go to home page" to="/" secondary={<Button variant="secondary" to="/products">See all products</Button>}>
      The link may be old or mistyped. You can also search from the top of the page.
    </EmptyState>
  );
};

export default NotFound;
