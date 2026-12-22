import './globals.css';

export const metadata = { title: 'My Prompt Vault' };

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
