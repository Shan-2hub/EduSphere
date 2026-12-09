import type { ReactNode } from 'react';
import './globals.css';

export const metadata = {
  title: 'EduSphere | Learn with intent',
  description: 'Discover learning paths, build skills and track progress with EduSphere.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
