import { render, screen } from '@testing-library/react';
import App from './App';

beforeEach(() => {
  localStorage.clear();
});

test('shows the login page when the user is not logged in', () => {
  render(<App />);
  expect(screen.getByText(/please log in to use the application/i)).toBeInTheDocument();
  expect(screen.getByPlaceholderText(/username/i)).toBeInTheDocument();
});

test('shows the app navigation when the user is already logged in', () => {
  localStorage.setItem('loggedIn', 'true');
  render(<App />);
  expect(screen.queryByText(/please log in to use the application/i)).not.toBeInTheDocument();
});
